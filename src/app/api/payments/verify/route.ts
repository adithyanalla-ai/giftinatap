import { serverCapabilities, serverEnv } from "@/lib/server/env";
import { verifyPaymentSignature } from "@/lib/server/payments";
import { badRequest, json, readJson, unavailable } from "@/lib/server/http";

/**
 * POST /api/payments/verify { orderId, paymentId, signature }
 * Verifies the Checkout signature on the SERVER. Even a valid signature only marks the order paid in the database
 * (and the webhook is the source of truth); the browser callback never publishes a gift by itself.
 */
export async function POST(req: Request) {
  const b = await readJson(req);
  if (!b || typeof b.orderId !== "string" || typeof b.paymentId !== "string" || typeof b.signature !== "string") return badRequest("orderId, paymentId and signature are required.");
  const caps = serverCapabilities();
  if (!caps.payments) return unavailable("payments_unconfigured", "Online payment is not enabled yet.");
  if (!verifyPaymentSignature(b.orderId, b.paymentId, b.signature, serverEnv().razorpayKeySecret)) return json({ ok: false, code: "bad_signature" }, 400);
  if (!caps.database) return unavailable("database_unconfigured", "The signature is valid but there is no database to record it in yet.");
  return unavailable("not_implemented", "Recording verified payments is connected in the Supabase setup step.");
}
