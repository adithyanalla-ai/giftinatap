import { test } from "node:test";
import assert from "node:assert/strict";
import { buildGiftUrl } from "../../src/lib/publish-link";
import { csvCell, filterRows, parseRsvpRows, tally, toCsv } from "../../src/lib/rsvp-export";
import { renderEmail, safeLink, EMAIL_TEMPLATES } from "../../src/lib/email/templates";
import { mailerMode } from "../../src/lib/email/mailer";
import { processEmails, type EmailRow, type EmailStore } from "../../src/lib/email/worker";

const SLUG = "abcDEF123_-xyz789AB";

test("production links always use the canonical domain, never a deployment or alias address", () => {
  assert.equal(buildGiftUrl(SLUG, "https://giftinatap-abc.vercel.app", "https://tapforsurprise.com", "production"), `https://tapforsurprise.com/g/${SLUG}`);
  assert.equal(buildGiftUrl(SLUG, "https://www.tapforsurprise.com", "https://tapforsurprise.com/", "production"), `https://tapforsurprise.com/g/${SLUG}`);
});
test("preview and local development keep their own origin so testing opens the preview", () => {
  assert.equal(buildGiftUrl(SLUG, "https://preview-x.vercel.app", "https://tapforsurprise.com", "preview"), `https://preview-x.vercel.app/g/${SLUG}`);
  assert.equal(buildGiftUrl(SLUG, "http://localhost:3100", undefined, undefined), `http://localhost:3100/g/${SLUG}`);
});
test("a malformed slug or a non-https canonical URL never produces a link to somewhere else", () => {
  assert.equal(buildGiftUrl("../admin", "https://x.test"), null);
  assert.equal(buildGiftUrl("short", "https://x.test"), null);
  assert.equal(buildGiftUrl(null, "https://x.test"), null);
  assert.equal(buildGiftUrl(SLUG, "https://page.test", "http://evil.test", "production"), `https://page.test/g/${SLUG}`);
});

const raw = [
  { id: "1", created_at: "2026-12-01T10:00:00Z", payload: { name: "Asha Rao", attending: "yes", guests: 3 } },
  { id: "2", created_at: "2026-12-02T10:00:00Z", payload: { name: "=HYPERLINK(\"http://x\")", attending: "maybe", guests: 2 } },
  { id: "3", created_at: "2026-12-03T10:00:00Z", payload: { name: "Ben, \"B\" Roy", attending: "no", guests: 1 } },
  { id: "4", created_at: "2026-12-04T10:00:00Z", payload: { nonsense: true } },
];
test("RSVP rows: malformed payloads are skipped, counts and guest totals add up", () => {
  const rows = parseRsvpRows(raw);
  assert.equal(rows.length, 3);
  assert.deepEqual(tally(rows), { replies: 3, yes: 1, maybe: 1, no: 1, guestsYes: 3, guestsMaybe: 2 });
  assert.equal(filterRows(rows, "asha", "all").length, 1);
  assert.equal(filterRows(rows, "", "no").length, 1);
  assert.equal(filterRows(rows, "zzz", "all").length, 0);
});
test("CSV export neutralises spreadsheet formulas and escapes quotes and commas", () => {
  assert.equal(csvCell("=1+1"), "'=1+1");
  assert.equal(csvCell("+44"), "'+44");
  assert.equal(csvCell("@cmd"), "'@cmd");
  assert.equal(csvCell('Ben, "B"'), '"Ben, ""B"""');
  const csv = toCsv(parseRsvpRows(raw));
  assert.ok(csv.startsWith("Name,Attending,Guests,Replied at (UTC)\r\n"));
  assert.ok(!/^=/m.test(csv));
  assert.equal(csv.trim().split("\r\n").length, 4);
});

test("every template renders subject, html and text, escapes input and never emits a script", () => {
  for (const t of EMAIL_TEMPLATES) {
    const r = renderEmail(t, { giftName: "<script>alert(1)</script>", guestName: "<img src=x onerror=1>", answer: "yes", guests: 2, link: "https://tapforsurprise.com/g/abc12345", subject: "Service note", body: "<b>b</b>" });
    assert.ok(r.subject.length > 3 && r.html.includes("<html") && r.text.length > 3, t);
    assert.ok(!/<script/i.test(r.html) && !/<img src=x/i.test(r.html), `${t} did not escape`);
    assert.ok(r.html.includes("connect@tapforsurprise.com"), t);
    assert.ok(r.html.includes("#6B3657"), t);
  }
});
test("links in emails must be https (or localhost) and carry no credentials", () => {
  assert.equal(safeLink("javascript:alert(1)"), null);
  assert.equal(safeLink("http://evil.test/x"), null);
  assert.equal(safeLink("https://user:pw@x.test/"), null);
  assert.ok(safeLink("https://tapforsurprise.com/g/abc12345"));
  assert.ok(!renderEmail("gift_published", { link: "javascript:alert(1)" }).html.includes("javascript:"));
});
test("the only payment e-mails are the V6.0 purchase receipt and refund update; there is no invoice / tax-invoice template", () => {
  assert.deepEqual(EMAIL_TEMPLATES.filter((t) => /pay|invoice|refund|receipt/i.test(t)).sort(), ["purchase_receipt", "refund_update"]);
});

test("the mailer is off unless explicitly enabled and fully configured; no secret is ever read from source", () => {
  assert.equal(mailerMode({}).mode, "off");
  assert.equal(mailerMode({ EMAIL_ENABLED: "true" }).mode, "off");
  assert.match(mailerMode({ EMAIL_ENABLED: "true" }).reason ?? "", /SMTP_HOST/);
  assert.equal(mailerMode({ EMAIL_ENABLED: "true", EMAIL_DRY_RUN: "true" }).mode, "dry-run");
  assert.equal(mailerMode({ EMAIL_ENABLED: "true", EMAIL_FROM: "a", SMTP_HOST: "h", SMTP_PORT: "587", SMTP_USER: "u", SMTP_PASS: "p" }).mode, "smtp");
});

function fakeStore(rows: EmailRow[]) {
  const log = { finished: [] as { id: string; ok: boolean; pid: string | null; err: string | null }[], claims: 0 };
  const store: EmailStore = {
    async claim() { log.claims++; return rows; },
    async finish(id, ok, pid, err) { log.finished.push({ id, ok, pid, err }); },
    async pendingCount() { return rows.length; },
  };
  return { store, log };
}
const row = (id: string, to: string | null = "a@example.invalid", template = "welcome"): EmailRow => ({ id, template, to_email: to, payload: {}, attempts: 1 });

test("worker: off and dry-run claim nothing, send nothing, mark nothing", async () => {
  for (const mode of ["off", "dry-run"] as const) {
    const { store, log } = fakeStore([row("1")]);
    let sent = 0;
    const s = await processEmails(store, async () => { sent++; return { ok: true, providerId: "x" }; }, mode, "w");
    assert.equal(sent, 0); assert.equal(log.claims, 0); assert.equal(log.finished.length, 0); assert.equal(s.pending, 1);
  }
});
test("worker: marks sent only with the provider id; failures are reported, not marked sent", async () => {
  const { store, log } = fakeStore([row("ok"), row("bad"), row("noaddr", null)]);
  const s = await processEmails(store, async (m) => m.to === "a@example.invalid" && log.finished.length === 0 ? { ok: true, providerId: "<id-1>" } : { ok: false, error: "smtp 451", permanent: false }, "smtp", "w");
  assert.equal(s.sent, 1); assert.equal(s.failed, 1); assert.equal(s.skipped, 1);
  const ok = log.finished.find((f) => f.id === "ok")!;
  assert.ok(ok.ok && ok.pid === "<id-1>");
  assert.ok(log.finished.filter((f) => f.id !== "ok").every((f) => !f.ok && f.pid === null));
});
test("worker: an unknown template is never sent", async () => {
  const { store, log } = fakeStore([row("1", "a@example.invalid", "marketing_blast")]);
  let sent = 0;
  await processEmails(store, async () => { sent++; return { ok: true, providerId: "x" }; }, "smtp", "w");
  assert.equal(sent, 0); assert.equal(log.finished[0]!.ok, false);
});
