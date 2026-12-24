import { adminSupabase } from "@/lib/supabase/admin";
import { currentUser } from "@/lib/supabase/server";
import { publicCapabilities } from "@/lib/config";
import { json } from "@/lib/server/http";
import { badPhotoPaths, newSlug } from "@/lib/server/publish";
import type { GiftContent } from "@/lib/templates/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Publish a gift from the customer's account. The customer is verified with the Auth server, ownership and the entitlement are read
 * through THEIR session (row-level security), and only then the protected database function runs with the server credential. No valid,
 * unused entitlement means no publish: this route never creates entitlements or orders and never takes a price from the client.
 */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return json({ ok: false, code: "bad_request", message: "That gift id is not valid." }, 400);
  if (!publicCapabilities().publishing) return json({ ok: false, code: "unavailable", message: "Publishing is not switched on yet. No link was created." }, 503);
  const who = await currentUser();
  if (!who) return json({ ok: false, code: "unauthenticated", message: "Please sign in to publish." }, 401);
  const admin = adminSupabase();
  if (!admin) return json({ ok: false, code: "unavailable", message: "Publishing is not available right now." }, 503);

  const g = await who.db.from("gifts").select("id, owner_id, template_id, status, slug, content").eq("id", id).maybeSingle();
  if (g.error) return json({ ok: false, code: "unavailable", message: "We couldn't check this gift. Please try again." }, 503);
  const gift = g.data as { id: string; owner_id: string; template_id: string; status: string; slug: string | null; content: GiftContent } | null;
  if (!gift || gift.owner_id !== who.user.id) return json({ ok: false, code: "not_found", message: "We couldn't find that gift in your account." }, 404);
  if (gift.status === "published") return json({ ok: false, code: "already_published", message: "This gift is already published." }, 409);
  if (gift.status === "archived") return json({ ok: false, code: "archived", message: "Restore this gift from the archive before publishing." }, 409);

  const media = await who.db.from("gift_media").select("storage_path").eq("gift_id", id);
  if (media.error) return json({ ok: false, code: "unavailable", message: "We couldn't check the photographs. Please try again." }, 503);
  const bad = badPhotoPaths(who.user.id, id, gift.content, (media.data ?? []).map((m: { storage_path: string }) => m.storage_path));
  if (bad.length) return json({ ok: false, code: "bad_media", message: "A photograph on this gift is not properly uploaded. Re-add it in the studio and try again." }, 422);

  // An entitlement for this experience: one already attached to this gift, otherwise an unused one.
  const ents = await who.db.from("entitlements").select("id, status, gift_id, template_id").eq("template_id", gift.template_id).in("status", ["unused", "attached", "consumed"]);
  if (ents.error) return json({ ok: false, code: "unavailable", message: "We couldn't check your entitlements. Please try again." }, 503);
  type Ent = { id: string; status: string; gift_id: string | null };
  const list = (ents.data ?? []) as Ent[];
  const ent = list.find((e) => e.gift_id === id) ?? list.find((e) => e.gift_id === null && (e.status === "unused" || e.status === "attached"));
  if (!ent) return json({ ok: false, code: "no_entitlement", message: "Publishing this experience needs a purchased or granted publish credit. None is available on your account, so nothing was published." }, 402);

  const slug = gift.slug ?? newSlug(); // a gift that was published before keeps its link (the database enforces it)
  const r = await admin.rpc("publish_gift_with_entitlement", { p_gift: id, p_entitlement: ent.id, p_slug: slug });
  if (r.error) return json({ ok: false, code: "publish_failed", message: "We couldn't publish this gift. Nothing was changed. Please try again." }, 409);
  return json({ ok: true, slug, url: `/g/${slug}` });
}
