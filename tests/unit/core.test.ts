import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { computeQuote, formatInr, rupeesToPaise, quoteFor } from "../../src/lib/pricing";
import { initialPublish, publishReducer, type PublishState, type PublishEvent } from "../../src/lib/gifts/publish-machine";
import { verifyPaymentSignature, verifyWebhookSignature } from "../../src/lib/server/payments";
import { isShareableUrl, whatsappUrl, qrSvg } from "../../src/lib/share";
import { fixtureRepository, unconfiguredRepository, FIXTURE_SLUGS } from "../../src/lib/gifts/repository";
import { validateContent } from "../../src/lib/gifts/validate";
import { getTemplate, cloneSample, TEMPLATES } from "../../src/lib/templates/registry";
import { validateEmail, validatePassword, authService } from "../../src/lib/auth";

test("pricing uses integer paise and Indian grouping", () => {
  assert.equal(rupeesToPaise("499"), 49900);
  assert.equal(rupeesToPaise("12.5"), 1250);
  assert.equal(rupeesToPaise("0.07"), 7);
  assert.throws(() => rupeesToPaise("1.234"));
  assert.equal(formatInr(49900), "₹499");
  assert.equal(formatInr(123456789), "₹12,34,567.89");
  assert.equal(formatInr(100000000), "₹10,00,000");
});
test("quotes: percent rounds down, never negative, catalog price applies", () => {
  const q = computeQuote(9999, "x", { code: "A", kind: "percent", value: 10 });
  assert.equal(q.discountPaise, 999); assert.equal(q.totalPaise, 9000);
  assert.equal(computeQuote(500, "x", { code: "B", kind: "flat", value: 9999 }).totalPaise, 0);
  const one = quoteFor("will-you-be-mine");
  assert.equal(one.configured, true); assert.equal(one.totalPaise, 17900);
});

const run = (evs: PublishEvent[], from: PublishState = initialPublish) => evs.reduce(publishReducer, from);
test("publish machine: a client payment callback alone can never publish", () => {
  let s = run([{ t: "VALIDATE" }, { t: "VALID" }, { t: "CONFIRM", capsOk: true, paymentRequired: true }, { t: "PAY" }, { t: "PAYMENT_CLIENT_DONE" }]);
  assert.equal(s.s, "verifying");
  s = publishReducer(s, { t: "SERVER_CONFIRMED", url: "https://x/g/abcdefgh" });
  assert.equal(s.s, "verifying", "cannot skip server verification");
  s = run([{ t: "SERVER_VERIFIED" }, { t: "SERVER_CONFIRMED", url: "https://x/g/abcdefgh" }], s);
  assert.equal(s.s, "published");
});
test("publish machine: unavailable, invalid, failure and retry", () => {
  assert.equal(run([{ t: "VALIDATE" }, { t: "VALID" }, { t: "CONFIRM", capsOk: false, capability: "payments", paymentRequired: true }]).s, "unavailable");
  assert.equal(run([{ t: "VALIDATE" }, { t: "INVALID", problems: ["a"] }]).s, "invalid");
  const f = run([{ t: "VALIDATE" }, { t: "VALID" }, { t: "CONFIRM", capsOk: true, paymentRequired: true }, { t: "PAY" }, { t: "PAYMENT_FAILED", error: "declined" }]);
  assert.equal(f.s, "failed");
  assert.equal(publishReducer(f, { t: "RETRY" }).s, "awaiting_payment");
  assert.equal(run([{ t: "SERVER_CONFIRMED", url: "u" }]).s, "editing", "cannot publish from editing");
});

test("razorpay signatures verify, and tampering fails", () => {
  const sig = createHmac("sha256", "sekret").update("order_1|pay_1").digest("hex");
  assert.ok(verifyPaymentSignature("order_1", "pay_1", sig, "sekret"));
  assert.ok(!verifyPaymentSignature("order_1", "pay_2", sig, "sekret"));
  assert.ok(!verifyPaymentSignature("order_1", "pay_1", sig, ""));
  const body = '{"event":"payment.captured"}';
  const w = createHmac("sha256", "wh").update(body).digest("hex");
  assert.ok(verifyWebhookSignature(body, w, "wh"));
  assert.ok(!verifyWebhookSignature(body + " ", w, "wh"));
  assert.ok(!verifyWebhookSignature(body, "zz", "wh"));
});

test("sharing refuses anything that is not a confirmed gift URL", async () => {
  assert.ok(isShareableUrl("https://giftinatap.vercel.app/g/abcdefgh1234"));
  assert.ok(!isShareableUrl("https://giftinatap.vercel.app/preview/royal-vows"));
  assert.ok(!isShareableUrl("javascript:alert(1)"));
  assert.ok(!isShareableUrl("http://evil.example/g/abcdefgh1234"));
  assert.equal(whatsappUrl("nonsense"), null);
  assert.match(whatsappUrl("https://giftinatap.vercel.app/g/abcdefgh1234")!, /^https:\/\/wa\.me\/\?text=/);
  assert.match((await qrSvg("https://giftinatap.vercel.app/g/abcdefgh1234"))!, /<svg/);
  assert.equal(await qrSvg("https://x.example"), null);
});

test("recipient repository: states and no leakage", async () => {
  assert.deepEqual(await unconfiguredRepository.getRecipientGift("abcdefgh1234"), { ok: false, reason: "unconfigured" });
  assert.deepEqual(await unconfiguredRepository.getRecipientGift("../x"), { ok: false, reason: "invalid" });
  assert.equal((await fixtureRepository.getRecipientGift(FIXTURE_SLUGS.published)).ok, true);
  for (const [k, r] of [["unpublished", "unpublished"], ["deleted", "deleted"], ["expired", "expired"]] as const) {
    const res = await fixtureRepository.getRecipientGift(FIXTURE_SLUGS[k]);
    assert.deepEqual(res, { ok: false, reason: r });
  }
  assert.deepEqual(await fixtureRepository.getRecipientGift("nosuchslug123"), { ok: false, reason: "not_found" });
  await assert.rejects(unconfiguredRepository.listGifts("u"));
});

test("content validation: Unicode counted by code point, control chars rejected", () => {
  const meta = getTemplate("will-you-be-mine")!;
  const c = cloneSample(meta);
  assert.deepEqual(validateContent(meta, c), {});
  c.recipientName = "అనిక నమస్తే";
  assert.equal(validateContent(meta, c).recipientName, undefined);
  c.recipientName = "अ".repeat(41); assert.ok(validateContent(meta, c).recipientName);
  c.recipientName = "ok\u0007"; assert.ok(validateContent(meta, c).recipientName);
  c.recipientName = ""; assert.match(validateContent(meta, c).recipientName!, /required/);
  c.recipientName = "A"; (c as unknown as Record<string, unknown>).musicUrl = "https://x/y.mp3"; assert.equal((validateContent(meta, c) as Record<string, unknown>).musicUrl, undefined); // V6.0.1: the music field is not validated or accepted any more
});

test("registry: twelve unique templates, every one with a sample that validates", () => {
  assert.equal(TEMPLATES.length, 12);
  assert.equal(new Set(TEMPLATES.map((t) => t.id)).size, 12);
  for (const t of TEMPLATES) assert.deepEqual(validateContent(t, cloneSample(t)), {}, t.id);
});

test("auth is unavailable until configured and validates input", async () => {
  assert.equal(authService.available(), false);
  assert.equal(await authService.session(), null);
  await assert.rejects(authService.signIn("a@b.co", "x"));
  assert.ok(validateEmail("nope")); assert.equal(validateEmail("a@b.co"), null);
  assert.ok(validatePassword("short")); assert.equal(validatePassword("longenough1"), null);
});
