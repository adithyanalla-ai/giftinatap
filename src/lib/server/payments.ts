import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Razorpay verification primitives. Real, tested cryptography that needs no network or account.
 * Order creation (a call to Razorpay) is deliberately NOT implemented until credentials exist.
 */
const safeEq = (a: string, b: string) => {
  const x = Buffer.from(a, "utf8"), y = Buffer.from(b, "utf8");
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Checkout callback signature: HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
export function verifyPaymentSignature(orderId: string, paymentId: string, signature: string, keySecret: string): boolean {
  if (!orderId || !paymentId || !signature || !keySecret) return false;
  return safeEq(createHmac("sha256", keySecret).update(`${orderId}|${paymentId}`).digest("hex"), signature);
}

/** Webhook signature: HMAC_SHA256(raw request body, webhook_secret). Must be given the RAW body string. */
export function verifyWebhookSignature(rawBody: string, signature: string, webhookSecret: string): boolean {
  if (!rawBody || !signature || !webhookSecret) return false;
  return safeEq(createHmac("sha256", webhookSecret).update(rawBody).digest("hex"), signature);
}
