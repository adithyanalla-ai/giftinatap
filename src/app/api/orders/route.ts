import { serverCapabilities } from "@/lib/server/env";
import { badRequest, readJson, unavailable, crossSiteRefused, crossSite } from "@/lib/server/http";
import { getTemplate } from "@/lib/templates/registry";

/**
 * POST /api/orders  { giftId, templateId }
 * Contract: the server resolves the price from its own table. Any `amount` sent by the client is ignored.
 * Order creation with Razorpay is not connected in this phase, so this answers 503 and creates nothing.
 */
export async function POST(req: Request) {
  if (crossSiteRefused(req)) return crossSite();
  const body = await readJson(req);
  if (!body) return badRequest("Send a small JSON body.");
  if (typeof body.giftId !== "string" || typeof body.templateId !== "string" || !getTemplate(body.templateId)) return badRequest("giftId and a valid templateId are required.");
  if (!serverCapabilities().payments || !serverCapabilities().database) return unavailable("payments_unconfigured", "Online payment is not enabled yet. No order was created and nothing was charged.");
  return unavailable("not_implemented", "Order creation is connected in the Razorpay setup step.");
}
