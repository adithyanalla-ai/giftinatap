import { json } from "@/lib/server/http";
import { handleWebhook } from "@/lib/server/commerce";
import { payDeps } from "@/lib/server/pay-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Razorpay webhook. Authenticated by the X-Razorpay-Signature HMAC over the RAW body (not by cookies or CSRF origin: Razorpay is not a browser).
 * It answers 2xx only after the event was durably processed (or is a known duplicate / an event we deliberately ignore). Any failure answers 5xx so
 * Razorpay retries, and the retry is safe because fulfilment is idempotent.
 */
export async function POST(req: Request) {
  const pd = payDeps(false);
  if (!pd.ok) return pd.res;
  const raw = await req.text();
  if (raw.length > 262_144) return json({ ok: false, code: "too_large" }, 413);
  const r = await handleWebhook(pd.deps, raw, req.headers.get("x-razorpay-signature"), req.headers.get("x-razorpay-event-id"));
  return json(r.body, r.status);
}
