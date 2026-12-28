import { test } from "node:test";
import assert from "node:assert/strict";
import { processEmails, type EmailStore, type EmailRow } from "../../src/lib/email/worker";
import type { SendResult } from "../../src/lib/email/mailer";

const row = (id: string): EmailRow => ({ id, template: "welcome", to_email: `${id}@example.invalid`, payload: {}, attempts: 1 });
function store(rows: EmailRow[], over: Partial<EmailStore> = {}) {
  const log: string[] = [];
  const s: EmailStore & { log: string[] } = {
    log, async claim() { log.push("claim"); return rows; }, async finish(id, ok) { log.push(`finish:${id}:${ok}`); },
    async supportsOutcomes() { return true; }, async begin(id) { log.push(`begin:${id}`); return true; }, async recover() { log.push("recover"); return 0; },
    async record(id, r) { log.push(`record:${id}:${r.ok ? "accepted" : r.outcome}`); }, async pendingCount() { return 0; }, ...over,
  };
  return s;
}
const okSend = (log: string[]) => async (m: { to: string }): Promise<SendResult> => { log.push(`smtp:${m.to}`); return { ok: true, providerId: "<id@mail.invalid>" }; };

test("recovery runs first, then claim, then begin BEFORE every SMTP call", async () => {
  const s = store([row("a")]); await processEmails(s, okSend(s.log), "smtp", "w1");
  assert.deepEqual(s.log, ["recover", "claim", "begin:a", "smtp:a@example.invalid", "record:a:accepted"]);
});
test("if the database refuses to begin the attempt, NOTHING is sent for that row", async () => {
  const s = store([row("a"), row("b")], { async begin(id) { s.log.push(`begin:${id}`); return id === "b"; } });
  const r = await processEmails(s, okSend(s.log), "smtp", "w1");
  assert.ok(!s.log.includes("smtp:a@example.invalid") && s.log.includes("smtp:b@example.invalid")); assert.equal(r.skipped, 1); assert.equal(r.sent, 1);
});
test("if begin itself throws, the worker run fails closed: no SMTP call", async () => {
  const s = store([row("a")], { async begin() { throw new Error("db down"); } });
  await assert.rejects(processEmails(s, okSend(s.log), "smtp", "w1")); assert.ok(!s.log.some((x) => x.startsWith("smtp")));
});
test("SMTP accepted but the database write fails: the SMTP call is NOT repeated, the batch continues, and the gap is counted", async () => {
  let calls = 0; const s = store([row("a"), row("b")], { async record(id) { calls++; if (id === "a") throw new Error("db down"); } });
  const r = await processEmails(s, okSend(s.log), "smtp", "w1");
  assert.equal(s.log.filter((x) => x === "smtp:a@example.invalid").length, 1, "never sent twice");
  assert.equal(r.unrecorded, 1); assert.equal(r.sent, 2); assert.ok(calls >= 4, "recording is retried a few times first");
});
test("a transient recording failure that clears is recorded normally", async () => {
  let k = 0; const s = store([row("a")], { async record(id, r) { if (k++ < 2) throw new Error("blip"); s.log.push(`record:${id}:${r.ok}`); } });
  const r = await processEmails(s, okSend(s.log), "smtp", "w1"); assert.equal(r.unrecorded, undefined); assert.ok(s.log.includes("record:a:true"));
});
test("invalid credentials, rejection and timeout are recorded with their own outcome and never retried in the same pass", async () => {
  for (const outcome of ["failed", "rejected", "uncertain"] as const) {
    const s = store([row("a")]); const sends: string[] = [];
    const r = await processEmails(s, async (m) => { sends.push(m.to); return { ok: false, outcome, error: "x" }; }, "smtp", "w1");
    assert.equal(sends.length, 1); assert.ok(s.log.includes(`record:a:${outcome}`)); assert.equal(r.sent, 0);
    assert.equal(r.uncertain ?? 0, outcome === "uncertain" ? 1 : 0);
  }
});
test("duplicate job execution: the second worker, finding the rows taken, sends nothing", async () => {
  const s = store([]); const r = await processEmails(s, okSend(s.log), "smtp", "w2"); assert.equal(r.claimed, 0); assert.ok(!s.log.some((x) => x.startsWith("smtp")));
});
test("dry-run and off never recover, claim, begin or send", async () => {
  for (const mode of ["dry-run", "off"] as const) { const s = store([row("a")]); await processEmails(s, okSend(s.log), mode, "w"); assert.deepEqual(s.log, []); }
});
test("real delivery is blocked, with nothing claimed, when the database lacks the attempt-safety functions", async () => {
  const s = store([row("a")], { async supportsOutcomes() { return false; } }); const r = await processEmails(s, okSend(s.log), "smtp", "w");
  assert.match(r.blocked ?? "", /0011/); assert.deepEqual(s.log, []);
});
test("a recipient-less or unknown-template row is finished as failed before any attempt begins", async () => {
  const s = store([{ ...row("a"), to_email: null }]); await processEmails(s, okSend(s.log), "smtp", "w");
  assert.ok(s.log.includes("finish:a:false") && !s.log.some((x) => x.startsWith("begin") || x.startsWith("smtp")));
});
