import { test } from "node:test";
import assert from "node:assert/strict";
import { classifySmtpError, sanitiseSmtpText, maskEmail, mailerMode } from "../../src/lib/email/mailer";
import { runTestSend, testConfig, type ClaimedRow, type TestDeps } from "../../src/lib/email/test-send";
import { processEmails, type EmailStore } from "../../src/lib/email/worker";

const ENV = { EMAIL_ENABLED: "true", EMAIL_DRY_RUN: "true", EMAIL_FROM: "Tap <hello@example.invalid>", SMTP_HOST: "smtp.example.invalid", SMTP_PORT: "587", SMTP_USER: "u", SMTP_PASS: "p" };
const T_ENV = { ...ENV, EMAIL_TEST_ENABLED: "true", EMAIL_TEST_RECIPIENT: "Owner.Test@example.invalid" };

test("SMTP failures are classified conservatively: ambiguous means uncertain, never retried", () => {
  assert.equal(classifySmtpError({ code: "EAUTH", command: "AUTH PLAIN", responseCode: 535 }).outcome, "rejected", "a 5xx answer is a permanent refusal");
  assert.equal(classifySmtpError({ code: "EAUTH" }).outcome, "failed", "login failure: nothing was sent");
  assert.equal(classifySmtpError({ code: "ECONNREFUSED" }).outcome, "failed");
  assert.equal(classifySmtpError({ code: "ETIMEDOUT", command: "CONN" }).outcome, "failed", "timeout while connecting: nothing was sent");
  assert.equal(classifySmtpError({ responseCode: 451, command: "DATA" }).outcome, "failed", "a 4xx answer means the server did not accept it");
  assert.equal(classifySmtpError({ code: "ETIMEDOUT", command: "DATA" }).outcome, "uncertain", "timeout after the body was sent: unknown");
  assert.equal(classifySmtpError({ code: "ESOCKET" }).outcome, "uncertain", "connection dropped at an unknown point");
  assert.equal(classifySmtpError(new Error("something odd")).outcome, "uncertain", "anything unrecognised is treated as uncertain");
  assert.equal(classifySmtpError(undefined).outcome, "uncertain");
});
test("stored SMTP text never carries addresses or opaque tokens", () => {
  const t = sanitiseSmtpText("550 5.1.1 <priya.sharma@gmail.com> unknown; token AbCdEfGhIjKlMnOpQrStUvWxYz0123456789 ok");
  assert.ok(!t.includes("priya.sharma") && !t.includes("AbCdEfGh") && t.includes("p***@g***.com"));
  assert.ok(sanitiseSmtpText("x".repeat(500)).length <= 200);
  assert.equal(maskEmail("not-an-address"), "***");
});
test("the regular worker stays in dry-run even when the test path is fully configured", () => {
  assert.equal(mailerMode(T_ENV).mode, "dry-run");
  assert.equal(mailerMode({ ...T_ENV, EMAIL_DRY_RUN: "false" }).mode, "smtp");
});
test("the test path is disabled by default and names what is missing, never a value", () => {
  assert.equal(testConfig({}).ready, false);
  assert.match(testConfig(ENV).why ?? "", /EMAIL_TEST_ENABLED/);
  assert.match(testConfig({ ...ENV, EMAIL_TEST_ENABLED: "true" }).why ?? "", /EMAIL_TEST_RECIPIENT/);
  assert.match(testConfig({ ...ENV, EMAIL_TEST_ENABLED: "true", EMAIL_TEST_RECIPIENT: "a@b.c, d@e.f" }).why ?? "", /single valid address/, "a list of recipients is refused");
  assert.match(testConfig({ EMAIL_TEST_ENABLED: "true", EMAIL_TEST_RECIPIENT: "a@example.invalid" }).why ?? "", /missing/);
  const c = testConfig(T_ENV); assert.equal(c.ready, true); assert.ok(!JSON.stringify(c).includes("SMTP_PASS"));
});

const row = (over: Partial<ClaimedRow> = {}): ClaimedRow => ({ id: "r1", template: "welcome", to_email: "owner.test@example.invalid", payload: {}, attempts: 1, ...over });
function deps(over: Partial<TestDeps> = {}): TestDeps & { log: string[] } {
  const log: string[] = [];
  return { log, async claim(...a) { log.push("claim:" + a[3]); return row(); }, async record(_id, r) { log.push("record:" + (r.ok ? "accepted" : r.outcome)); }, async send(m) { log.push("send:" + m.to); return { ok: true, providerId: "<m1@mail.invalid>", accepted: ["o***@e***.invalid"] }; }, ...over };
}
test("a blocked configuration claims and sends nothing", async () => {
  const d = deps(); const r = await runTestSend(d, testConfig(ENV), { id: "r1", confirmation: "c", actor: "a" });
  assert.deepEqual(r, { state: "blocked", why: "EMAIL_TEST_ENABLED is not 'true'" }); assert.deepEqual(d.log, []);
});
test("a valid confirmation sends exactly one message to the approved recipient and records acceptance", async () => {
  const d = deps(); const r = await runTestSend(d, testConfig(T_ENV), { id: "r1", confirmation: "c", actor: "a" });
  assert.equal(r.state, "done"); assert.deepEqual(d.log, ["claim:Owner.Test@example.invalid", "send:owner.test@example.invalid", "record:accepted"]);
});
test("when the database refuses the claim (expired, reused, wrong row) nothing is sent", async () => {
  const d = deps({ async claim() { return null; } }); const r = await runTestSend(d, testConfig(T_ENV), { id: "r1", confirmation: "c", actor: "a" });
  assert.equal(r.state, "not_claimed"); assert.ok(!d.log.some((x) => x.startsWith("send")));
});
test("a row that resolves to any other address is never sent, even if the database let it through", async () => {
  const d = deps({ async claim() { return row({ to_email: "victim@example.invalid" }); } });
  const r = await runTestSend(d, testConfig(T_ENV), { id: "r1", confirmation: "c", actor: "a" });
  assert.deepEqual(r, { state: "done", outcome: "failed" }); assert.ok(!d.log.some((x) => x.startsWith("send")));
});
test("an exception while sending is recorded as UNCERTAIN, not as a safe failure", async () => {
  const d = deps({ async send() { throw new Error("socket exploded"); } });
  const r = await runTestSend(d, testConfig(T_ENV), { id: "r1", confirmation: "c", actor: "a" });
  assert.deepEqual(r, { state: "done", outcome: "uncertain" }); assert.ok(d.log.includes("record:uncertain"));
});
test("rejection and failure are reported as such", async () => {
  for (const o of ["rejected", "failed", "uncertain"] as const) {
    const d = deps({ async send() { return { ok: false, outcome: o, error: "x" }; } });
    assert.deepEqual(await runTestSend(d, testConfig(T_ENV), { id: "r", confirmation: "c", actor: "a" }), { state: "done", outcome: o });
  }
});

function store(over: Partial<EmailStore> = {}) {
  const log: string[] = [];
  const s: EmailStore & { log: string[] } = { log, async claim() { return [{ id: "e1", template: "welcome", to_email: "a@example.invalid", payload: {}, attempts: 1 }]; }, async finish(id, ok) { log.push(`finish:${id}:${ok}`); }, async pendingCount() { return 3; }, ...over };
  return s;
}
test("real delivery is refused until the database can record precise outcomes (no duplicate risk)", async () => {
  const s = store({ async supportsOutcomes() { return false; } }); let sent = 0;
  const r = await processEmails(s, async () => { sent++; return { ok: true, providerId: "x" }; }, "smtp", "w");
  assert.equal(sent, 0); assert.match(r.blocked ?? "", /0010/); assert.deepEqual(s.log, []);
});
test("the worker records the precise outcome and counts uncertain results without retrying", async () => {
  const rec: string[] = []; const s = store({ async supportsOutcomes() { return true; }, async record(_i, x) { rec.push(x.ok ? "accepted" : x.outcome ?? "failed"); } });
  const r = await processEmails(s, async () => ({ ok: false, outcome: "uncertain", error: "timeout" }), "smtp", "w");
  assert.deepEqual(rec, ["uncertain"]); assert.equal(r.uncertain, 1); assert.deepEqual(s.log, [], "the legacy finish path is not used, so nothing is re-queued");
});
test("dry-run still claims and sends nothing", async () => {
  const s = store(); let sent = 0; const r = await processEmails(s, async () => { sent++; return { ok: true, providerId: "x" }; }, "dry-run", "w");
  assert.equal(sent, 0); assert.equal(r.claimed, 0); assert.equal(r.pending, 3);
});

import { ackKey } from "../../src/lib/email/ack";
test("acknowledgement emails are limited to one per address per day, and the key holds no address", () => {
  const d = new Date("2026-12-27T10:00:00Z");
  assert.equal(ackKey("Priya@Example.com", d), ackKey(" priya@example.com ", d), "case and spaces do not create a second email");
  assert.notEqual(ackKey("priya@example.com", d), ackKey("priya@example.com", new Date("2026-12-28T00:00:01Z")), "the next day may be acknowledged again");
  assert.ok(!ackKey("priya@example.com", d).includes("priya") && ackKey("priya@example.com", d).length <= 160 && ackKey("priya@example.com", d).length >= 8);
});
