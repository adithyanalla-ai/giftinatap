import { serverEnv, serverCapabilities } from "@/lib/server/env";
import { verifyWebhookSignature } from "@/lib/server/payments";
import { json, unavailable } from "@/lib/server/http";

/**
 * Razorpay webhook. Needs the RAW body for signature verification, so it is read as text (never parsed first).
 * Until Supabase is connected the handler answers 503 so Razorpay retries later rather than losing the event.
 * Idempotency: once connected, upsert on `razorpay_event_id` (see supabase/migrations) so retries are safe.
 */
export async function POST(req: Request) {
  const caps = serverCapabilities();
  const secret = serverEnv().razorpayWebhookSecret;
  if (!secret) return unavailable("webhook_unconfigured", "Webhook secret is not configured.");
  const raw = await req.text();
  if (raw.length > 262_144) return json({ ok: false }, 413);
  if (!verifyWebhookSignature(raw, req.headers.get("x-razorpay-signature") ?? "", secret)) return json({ ok: false, code: "bad_signature" }, 400);
  if (!caps.database) return unavailable("database_unconfigured", "No database to record this event yet.");
  return unavailable("not_implemented", "Event processing is connected in the Supabase setup step.");
}
