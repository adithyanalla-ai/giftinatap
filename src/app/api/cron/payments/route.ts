import { json } from "@/lib/server/http";
import { reconcile } from "@/lib/server/commerce";
import { payDeps } from "@/lib/server/pay-context";
import { cronAuthorised } from "@/lib/submissions/outbox";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Payment reconciliation. GET with `Authorization: Bearer <CRON_SECRET>`. This repository creates NO schedule for it: until the owner adds one
 * (see docs/v6.0-owner-checklist.md) it only runs when called. It never creates a payment or a refund.
 */
export async function GET(req: Request) {
  if (!cronAuthorised(req.headers.get("authorization"), process.env.CRON_SECRET)) return json({ ok: false, code: "unauthorised" }, 401);
  const pd = payDeps(false);
  if (!pd.ok) return pd.res;
  return json({ ok: true, report: await reconcile(pd.deps) });
}
