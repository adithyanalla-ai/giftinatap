import { currentUser } from "@/lib/supabase/server";
import { json } from "@/lib/server/http";
import { syncOrder } from "@/lib/server/commerce";
import { payDeps } from "@/lib/server/pay-context";
import { rateLimitedAt } from "@/lib/submissions/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * GET /api/orders/{id}/status[?refresh=1]
 * The customer's own order state (row-level security). With refresh=1 and an unpaid order that has a Razorpay order, Razorpay is asked for the real
 * status first (this is how a payment whose confirmation was lost is recovered). No provider payloads are returned.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return json({ ok: false, code: "bad_request", message: "That order id is not valid." }, 400);
  const who = await currentUser();
  if (!who) return json({ ok: false, code: "unauthenticated", message: "Please sign in." }, 401);
  const cols = "id, amount_paise, currency, payment_status, fulfilment_state, refund_state, provider_order_state, razorpay_order_id, paid_at, fulfilled_at, product_id, is_test, last_payment_failure";
  let o = await who.db.from("orders").select(cols).eq("id", id).eq("owner_id", who.user.id).maybeSingle();
  if (o.error) return json({ ok: false, code: "unavailable", message: "We couldn't load that order." }, 503);
  if (!o.data) return json({ ok: false, code: "not_found", message: "We couldn't find that order in your account." }, 404);
  let row = o.data as unknown as { payment_status: string; razorpay_order_id: string | null; fulfilment_state: string };
  let refreshed: "none" | "ok" | "unreachable" = "none";
  if (new URL(req.url).searchParams.get("refresh") === "1" && row.razorpay_order_id && row.payment_status === "pending") {
    if (rateLimitedAt(`status:${who.user.id}`, 20)) return json({ ok: false, code: "rate_limited", message: "Please wait a moment before checking again." }, 429);
    const pd = payDeps(false);
    if (pd.ok) {
      const s = await syncOrder(pd.deps, id, "checkout");
      refreshed = s.ok ? "ok" : "unreachable";
      o = await who.db.from("orders").select(cols).eq("id", id).eq("owner_id", who.user.id).maybeSingle();
      if (o.data) row = o.data as unknown as typeof row;
    } else refreshed = "unreachable";
  }
  const ents = await who.db.from("entitlements").select("id, status, template_id, slot").eq("order_id", id);
  const e = (ents.data ?? []) as { status: string }[];
  const o2 = row as unknown as Record<string, unknown>;
  const { razorpay_order_id: _drop, ...safe } = o2; void _drop;
  return json({ ok: true, refreshed, order: safe, entitlements: { total: e.length, remaining: e.filter((x) => x.status === "unused").length } });
}
