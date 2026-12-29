import { adminAccess } from "@/lib/server/admin";
import { crossSite, crossSiteRefused, json } from "@/lib/server/http";
import { reconcile } from "@/lib/server/commerce";
import { payDeps } from "@/lib/server/pay-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** POST /api/admin/payments/reconcile: an administrator asks Razorpay about stale unpaid orders and refunds with an unknown outcome. Read-and-repair only: it never creates a payment or a refund. */
export async function POST(req: Request) {
  if (crossSiteRefused(req)) return crossSite();
  const a = await adminAccess();
  if (a.mode !== "real" || !a.roles.includes("admin")) return json({ ok: false, code: "forbidden", message: "Only an administrator can reconcile payments." }, 403);
  const pd = payDeps(false);
  if (!pd.ok) return pd.res;
  return json({ ok: true, report: await reconcile(pd.deps) });
}
