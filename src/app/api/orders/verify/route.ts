import { currentUser } from "@/lib/supabase/server";
import { badRequest, crossSite, crossSiteRefused, json, readJson } from "@/lib/server/http";
import { confirmCheckout } from "@/lib/server/commerce";
import { payDeps } from "@/lib/server/pay-context";
import { rateLimitedAt } from "@/lib/submissions/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/orders/verify  { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature }
 * Success is decided here, never in the browser: ownership, stored order id, HMAC signature (constant time), then Razorpay's own record of the
 * payment (captured, amount, currency, order), then one atomic fulfilment. An authorised-only, failed, mismatched or unverifiable payment grants nothing.
 */
export async function POST(req: Request) {
  if (crossSiteRefused(req)) return crossSite();
  const b = await readJson(req);
  if (!b || typeof b.orderId !== "string" || !UUID.test(b.orderId) || typeof b.razorpay_order_id !== "string" || typeof b.razorpay_payment_id !== "string" || typeof b.razorpay_signature !== "string"
    || b.razorpay_order_id.length > 60 || b.razorpay_payment_id.length > 60 || b.razorpay_signature.length > 128) return badRequest("The payment details are incomplete.");
  const pd = payDeps(false);
  if (!pd.ok) return pd.res;
  const who = await currentUser();
  if (!who) return json({ ok: false, code: "unauthenticated", message: "Please sign in." }, 401);
  if (rateLimitedAt(`verify:${who.user.id}`, 30)) return json({ ok: false, code: "rate_limited", message: "Too many attempts. Please wait a minute." }, 429);
  const r = await confirmCheckout(pd.deps, who.db, who.user.id, { orderId: b.orderId, razorpay_order_id: b.razorpay_order_id, razorpay_payment_id: b.razorpay_payment_id, razorpay_signature: b.razorpay_signature });
  if (!r.ok) return json({ ok: false, code: r.code, message: r.message }, r.status);
  return json({ ok: true, state: r.state, orderId: r.orderId });
}
