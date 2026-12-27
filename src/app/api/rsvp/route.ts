import { adminSupabase } from "@/lib/supabase/admin";
import { enqueueEmail } from "@/lib/email/enqueue";
import { json, readJson } from "@/lib/server/http";
import { rateLimitedAt } from "@/lib/submissions/guard";
import { SLUG_RE } from "@/lib/gifts/repository";
import { rsvpDedupeKey, validateRsvp } from "@/lib/server/rsvp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const RSVP_TEMPLATES = new Set(["royal-vows", "sacred-beginnings", "secret-celebration"]);

/**
 * Anonymous guests reply to a PUBLISHED invitation. Anonymous visitors have no database access, so this route is the only writer;
 * it accepts a reply only for a published, unexpired gift of an RSVP-capable experience and stores exactly four fields.
 */
export async function POST(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "unknown";
  if (rateLimitedAt(`rsvp:${ip}`, 30)) return json({ ok: false, code: "rate_limited", message: "Too many replies from this connection. Please wait a few minutes and try again." }, 429);
  const body = await readJson(req, 2_048);
  if (!body) return json({ ok: false, code: "bad_request", message: "We couldn't read that reply." }, 400);
  const slug = typeof body.slug === "string" ? body.slug : "";
  if (!SLUG_RE.test(slug)) return json({ ok: false, code: "bad_request", message: "This invitation link is not valid." }, 400);
  const v = validateRsvp(body);
  if (!v.ok) return json({ ok: false, code: "invalid", message: v.message }, 422);
  const admin = adminSupabase();
  if (!admin) return json({ ok: false, code: "unavailable", message: "Replies aren't available right now." }, 503);

  const g = await admin.from("gifts").select("id, owner_id, template_id, status, expires_at").eq("slug", slug).maybeSingle();
  const gift = g.data as { id: string; owner_id: string; template_id: string; status: string; expires_at: string | null } | null;
  if (g.error) return json({ ok: false, code: "unavailable", message: "We couldn't send your reply. Please try again." }, 503);
  if (!gift || gift.status !== "published" || (gift.expires_at && new Date(gift.expires_at).getTime() <= Date.now()) || !RSVP_TEMPLATES.has(gift.template_id))
    return json({ ok: false, code: "closed", message: "This invitation is not accepting replies." }, 404);

  const ins = await admin.from("responses").insert({ gift_id: gift.id, kind: "rsvp", dedupe_key: rsvpDedupeKey(v.value.name), payload: { name: v.value.name, attending: v.value.attending, guests: v.value.guests } });
  if (ins.error) {
    if (ins.error.code === "23505") return json({ ok: false, code: "duplicate", message: "A reply for that name has already been sent. Thank you!" }, 409);
    return json({ ok: false, code: "unavailable", message: "We couldn't send your reply. Please try again." }, 503);
  }
  // Tell the owner, but never flood them: at most 10 reply emails per gift per hour (the replies themselves are all kept).
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const recent = await admin.from("email_outbox").select("id", { count: "exact", head: true }).like("dedupe_key", `rsvp:${gift.id}:%`).gte("created_at", since);
  if ((recent.count ?? 0) < 10) await enqueueEmail({ template: "rsvp_received", userId: gift.owner_id, dedupeKey: `rsvp:${gift.id}:${rsvpDedupeKey(v.value.name)}`, payload: { guestName: v.value.name, answer: v.value.attending, guests: v.value.guests, giftName: "your invitation" } });
  return json({ ok: true });
}
