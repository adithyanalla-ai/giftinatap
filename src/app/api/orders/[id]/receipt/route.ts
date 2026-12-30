import { currentUser } from "@/lib/supabase/server";
import { json } from "@/lib/server/http";
import { businessDetails, receiptHtml } from "@/lib/server/receipt";
import { rateLimitedAt } from "@/lib/submissions/guard";
import { safeRef } from "@/lib/protection/ref";
import { receiptState, reference, type Transaction } from "@/lib/commerce/transactions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Downloadable receipt for the signed-in customer's OWN completed payment (read through their session, so row-level security decides ownership). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return json({ ok: false, code: "bad_request", message: "That order id is not valid." }, 400);
  const who = await currentUser();
  if (!who) return json({ ok: false, code: "unauthenticated", message: "Please sign in." }, 401);
  // V6.0.2: download limit (best-effort, per instance) and an audit line that carries an opaque reference, never the email address.
  if (rateLimitedAt(`dl:receipt:${who.user.id}`, 20)) return json({ ok: false, code: "download_limit", message: "You have reached the download limit for now. Please try again in about 10 minutes." }, 429);
  const b = businessDetails();
  if (!b) return json({ ok: false, code: "business_unconfirmed", message: "Receipts will be available once the business details are confirmed." }, 503);
  const r = await who.db.from("orders").select("id, is_test, amount_paise, currency, payment_status, razorpay_payment_id, created_at, product_id, products(name, kind), order_items(product_id, unit_price_paise, products(name, kind))").eq("id", id).maybeSingle();
  if (r.error) return json({ ok: false, code: "unavailable", message: "We couldn't load that order." }, 503);
  const t = r.data as unknown as Transaction | null;
  if (!t) return json({ ok: false, code: "not_found", message: "We couldn't find that order in your account." }, 404);
  const st = receiptState(t, true);
  if (!st.available) return json({ ok: false, code: st.reason, message: "No receipt is available for this order." }, 409);
  console.info(JSON.stringify({ event: "download", kind: "receipt", account: safeRef(who.user.id), order: t.id, at: new Date().toISOString() }));
  return new Response(receiptHtml({ ...t, entitlements: [] }, b, who.user.email ?? ""), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Content-Disposition": `attachment; filename="receipt-${reference(t.id)}.html"`, "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'" },
  });
}
