import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { paymentConfig, mayPay as mayPayRaw, REASON_TEXT } from "../../src/lib/server/razorpay";
import { verifyPaymentSignature, verifyWebhookSignature } from "../../src/lib/server/payments";
import { renderEmail } from "../../src/lib/email/templates";

const base = { NEXT_PUBLIC_PAYMENTS_ENABLED: "true", NEXT_PUBLIC_RAZORPAY_KEY_ID: "rzp_test_abcDEF123456", RAZORPAY_KEY_ID: "rzp_test_abcDEF123456", RAZORPAY_KEY_SECRET: "s3cret", RAZORPAY_WEBHOOK_SECRET: "wh" } as Record<string, string>;
const why = (e: Record<string, string>) => { const c = paymentConfig(e as unknown as NodeJS.ProcessEnv); return c.ok ? "ok" : c.reason; };

test("payment configuration is validated before payments can be enabled", () => {
  assert.equal(why(base), "ok");
  assert.equal(why({}), "disabled"); assert.equal(why({ ...base, NEXT_PUBLIC_PAYMENTS_ENABLED: "false" }), "disabled"); assert.equal(why({ ...base, NEXT_PUBLIC_PAYMENTS_ENABLED: "TRUE" }), "disabled");
  assert.equal(why({ ...base, RAZORPAY_KEY_SECRET: "" }), "missing_keys"); assert.equal(why({ ...base, NEXT_PUBLIC_RAZORPAY_KEY_ID: "" }), "missing_keys");
  assert.equal(why({ ...base, NEXT_PUBLIC_RAZORPAY_KEY_ID: "rzp_test_otherKEY99999" }), "key_mismatch");
  assert.equal(why({ ...base, NEXT_PUBLIC_RAZORPAY_KEY_ID: "x", RAZORPAY_KEY_ID: "x" }), "bad_key");
  assert.equal(why({ ...base, RAZORPAY_WEBHOOK_SECRET: "" }), "missing_webhook_secret");
  for (const r of ["disabled", "missing_keys", "key_mismatch", "bad_key", "missing_webhook_secret", "live_not_allowed", "live_not_confirmed"] as const) assert.ok(REASON_TEXT[r].length > 20 && !/rzp_|secret/i.test(REASON_TEXT[r]));
});

test("a live key is refused outside Vercel production and needs an explicit confirmation even there; test and live are never mixed", () => {
  const live = { ...base, NEXT_PUBLIC_RAZORPAY_KEY_ID: "rzp_live_abcDEF123456", RAZORPAY_KEY_ID: "rzp_live_abcDEF123456" } as Record<string, string>;
  assert.equal(why(live), "live_not_allowed"); assert.equal(why({ ...live, VERCEL_ENV: "preview" }), "live_not_allowed"); assert.equal(why({ ...live, VERCEL_ENV: "development" }), "live_not_allowed");
  assert.equal(why({ ...live, VERCEL_ENV: "production" }), "live_not_confirmed"); assert.equal(why({ ...live, VERCEL_ENV: "production", RAZORPAY_LIVE_ENABLED: "true" }), "ok");
  assert.equal(why({ ...live, NEXT_PUBLIC_RAZORPAY_KEY_ID: "rzp_test_abcDEF123456" }), "key_mismatch");
});

test("test-mode payments on the public production site are tester-only", () => {
  const mayPay = (c: never, email: string | undefined, e: Record<string, string>) => mayPayRaw(c, email, e as unknown as NodeJS.ProcessEnv);
  const c = paymentConfig(base as unknown as NodeJS.ProcessEnv); assert.ok(c.ok);
  assert.equal(mayPay(c as never, "x@example.com", { ...base, VERCEL_ENV: "preview" }), true);
  assert.equal(mayPay(c as never, "x@example.com", { ...base, VERCEL_ENV: "production" }), false);
  assert.equal(mayPay(c as never, undefined, { ...base, VERCEL_ENV: "production", RAZORPAY_TEST_TESTER_EMAILS: "x@example.com" }), false);
  assert.equal(mayPay(c as never, "X@Example.com", { ...base, VERCEL_ENV: "production", RAZORPAY_TEST_TESTER_EMAILS: " a@b.c , x@example.com " }), true);
});

test("signature primitives: correct, altered, truncated, empty and length-mismatched values", () => {
  const sig = createHmac("sha256", "k").update("order_1|pay_1").digest("hex");
  assert.equal(verifyPaymentSignature("order_1", "pay_1", sig, "k"), true);
  assert.equal(verifyPaymentSignature("order_1", "pay_2", sig, "k"), false); assert.equal(verifyPaymentSignature("order_2", "pay_1", sig, "k"), false);
  assert.equal(verifyPaymentSignature("order_1", "pay_1", sig.slice(1), "k"), false); assert.equal(verifyPaymentSignature("order_1", "pay_1", "", "k"), false); assert.equal(verifyPaymentSignature("order_1", "pay_1", sig, ""), false);
  const w = createHmac("sha256", "wh").update('{"a":1}').digest("hex");
  assert.equal(verifyWebhookSignature('{"a":1}', w, "wh"), true); assert.equal(verifyWebhookSignature('{"a":1} ', w, "wh"), false); assert.equal(verifyWebhookSignature('{"a":1}', w, "other"), false);
});

test("purchase receipt and refund e-mails: honest wording, escaped values, test banner, no invented tax invoice", () => {
  const r = renderEmail("purchase_receipt", { productName: "<b>Royal Vows</b>", orderRef: "AB12CD34", amountPaise: 29900, paymentRef: "pay_x", isTest: true });
  assert.ok(!r.html.includes("<b>Royal")); assert.match(r.html, /not a tax invoice/i); assert.match(r.html, /Test mode/); assert.match(r.subject, /^\[Test\]/); assert.match(r.html, /₹299/);
  const live = renderEmail("purchase_receipt", { productName: "Pack", orderRef: "X", amountPaise: 39900, pack: true });
  assert.ok(!/Test mode/.test(live.html) && /three gift credits/.test(live.html) && !/GST|GSTIN/i.test(live.html));
  const f = renderEmail("refund_update", { orderRef: "AB12CD34", amountPaise: 5000 }); assert.match(f.html, /₹50/); assert.ok(!/GST/i.test(f.html));
});
