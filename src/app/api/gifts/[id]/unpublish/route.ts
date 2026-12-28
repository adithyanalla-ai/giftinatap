import { adminSupabase } from "@/lib/supabase/admin";
import { currentUser } from "@/lib/supabase/server";
import { enqueueEmail } from "@/lib/email/enqueue";
import { json, crossSiteRefused, crossSite } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Takes the gift's link offline (it can be republished later with the same link). Ownership is checked through the customer's session. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (crossSiteRefused(req)) return crossSite();
  const { id } = await ctx.params;
  if (!UUID.test(id)) return json({ ok: false, code: "bad_request", message: "That gift id is not valid." }, 400);
  const who = await currentUser();
  if (!who) return json({ ok: false, code: "unauthenticated", message: "Please sign in." }, 401);
  const admin = adminSupabase();
  if (!admin) return json({ ok: false, code: "unavailable", message: "Not available right now." }, 503);
  const g = await who.db.from("gifts").select("id, owner_id, status").eq("id", id).maybeSingle();
  const row = g.data as { owner_id: string; status: string } | null;
  if (g.error || !row || row.owner_id !== who.user.id) return json({ ok: false, code: "not_found", message: "We couldn't find that gift in your account." }, 404);
  if (row.status !== "published") return json({ ok: false, code: "not_published", message: "This gift is not published." }, 409);
  const r = await admin.rpc("unpublish_gift", { p_gift: id, p_actor: who.user.id });
  if (r.error) return json({ ok: false, code: "failed", message: "We couldn't unpublish this gift. Please try again." }, 500);
  await enqueueEmail({ template: "gift_unpublished", userId: who.user.id, dedupeKey: `unpublished:${id}:${Date.now()}`, payload: { giftName: "your gift" } });
  return json({ ok: true });
}
