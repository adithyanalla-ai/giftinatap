import { randomUUID } from "node:crypto";
import { currentUser } from "@/lib/supabase/server";
import { badRequest, crossSite, crossSiteRefused, json, readJson } from "@/lib/server/http";
import { mayPay } from "@/lib/server/razorpay";
import { beginCheckout } from "@/lib/server/commerce";
import { payDeps } from "@/lib/server/pay-context";
import { rateLimitedAt } from "@/lib/submissions/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/orders  { productId }   (an individual gift's template id, or a pack id)
 * The price is ALWAYS resolved on the server from the catalogue (integer paise, INR). Any amount, currency or discount in the request is ignored.
 * Signed-in customers only. A second request while an order is open (double click, second tab, refresh) reuses the same order and the same
 * Razorpay order, after asking Razorpay for its real status, so nobody is asked to pay twice.
 */
export async function POST(req: Request) {
  if (crossSiteRefused(req)) return crossSite();
  const body = await readJson(req);
  if (!body) return badRequest("Send a small JSON body.");
  if (typeof body.productId !== "string" || body.productId.length > 60) return badRequest("A productId is required.");
  const pd = payDeps();
  if (!pd.ok) return pd.res;
  const who = await currentUser();
  if (!who) return json({ ok: false, code: "unauthenticated", message: "Please sign in to continue to payment." }, 401);
  if (!mayPay(pd.deps.cfg, who.user.email)) return json({ ok: false, code: "payments_unavailable", message: "Online payment is not available to this account yet. Nothing was charged." }, 503);
  if (rateLimitedAt(`order:${who.user.id}`, 12)) return json({ ok: false, code: "rate_limited", message: "Too many attempts. Please wait a few minutes and try again." }, 429);
  const key = typeof body.requestKey === "string" && /^[A-Za-z0-9_-]{8,100}$/.test(body.requestKey) ? `${who.user.id.slice(0, 8)}-${body.requestKey}` : `srv-${randomUUID()}`;
  const r = await beginCheckout(pd.deps, who.user.id, body.productId, key);
  if (!r.ok) return json({ ok: false, code: r.code, message: r.message }, r.status);
  // Only what the browser needs to open Checkout. Never a secret, never the signature key.
  return json({ ok: true, orderId: r.orderId, razorpayOrderId: r.razorpayOrderId, amountPaise: r.amountPaise, currency: r.currency, keyId: r.keyId, mode: r.mode, name: "Tap For Surprise", description: r.productName, alreadyPaid: r.alreadyPaid === true });
}
