import { adminAccess } from "@/lib/server/admin";
import { badRequest, crossSite, crossSiteRefused, json, readJson } from "@/lib/server/http";
import { requestRefund } from "@/lib/server/commerce";
import { payDeps } from "@/lib/server/pay-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/admin/payments/refund { orderId, amountPaise, reason, requestKey, confirm }
 * Administrator only (checked again in the database function). Always an explicit action: nothing is refunded automatically. `confirm` must equal
 * the word REFUND. Entitlements and published gifts are NOT revoked by a refund; that needs an approved refund-access policy.
 */
export async function POST(req: Request) {
  if (crossSiteRefused(req)) return crossSite();
  const a = await adminAccess();
  if (a.mode !== "real" || !a.roles.includes("admin")) return json({ ok: false, code: "forbidden", message: "Only an administrator can refund." }, 403);
  const b = await readJson(req);
  if (!b || typeof b.orderId !== "string" || !UUID.test(b.orderId) || !Number.isInteger(b.amountPaise) || (b.amountPaise as number) < 1 || typeof b.reason !== "string" || typeof b.requestKey !== "string") return badRequest("orderId, amountPaise, reason and requestKey are required.");
  if (b.confirm !== "REFUND") return badRequest("Type REFUND to confirm.");
  const pd = payDeps(false);
  if (!pd.ok) return pd.res;
  const r = await requestRefund(pd.deps, a.user.id, b.orderId, b.amountPaise as number, b.reason, b.requestKey);
  if (!r.ok) return json({ ok: false, code: r.code, message: r.message }, r.status);
  return json({ ok: true, refundId: r.refundId, state: r.state });
}
