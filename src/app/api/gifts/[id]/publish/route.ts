import { adminSupabase } from "@/lib/supabase/admin";
import { currentUser } from "@/lib/supabase/server";
import { publicCapabilities } from "@/lib/config";
import { siteConfig } from "@/lib/site-config";
import { json, crossSiteRefused, crossSite } from "@/lib/server/http";
import { hasRemovedAudio, sanitizeGiftContent } from "@/lib/media/policy";
import { enqueueEmail } from "@/lib/email/enqueue";
import { assetProblem, badPhotoPaths, contentAssetRefs, newSlug } from "@/lib/server/publish";
import type { GiftContent, TemplateId } from "@/lib/templates/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Publish a gift from the customer's account. The customer is verified with the Auth server, ownership and the entitlement are read
 * through THEIR session (row-level security), and only then the protected database function runs with the server credential. No valid,
 * unused entitlement means no publish: this route never creates entitlements or orders and never takes a price from the client.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (crossSiteRefused(req)) return crossSite();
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

  // V6.0.1: music and audio attachments saved by an older draft are removed before anything is published (the snapshot is taken from this row).
  if (hasRemovedAudio(gift.content)) {
    gift.content = sanitizeGiftContent(gift.content);
    const up = await who.db.from("gifts").update({ content: gift.content }).eq("id", id).eq("owner_id", who.user.id);
    if (up.error) return json({ ok: false, code: "unavailable", message: "We couldn't prepare this gift for publishing. Please try again." }, 503);
  }

  // Library media (V5.4): each referenced item must be the customer's own, verified and of the right kind for where it is used.
  const refs = contentAssetRefs(gift.content);
  if (refs.all.length) {
    const rows = await who.db.from("media_assets").select("id, kind, status").in("id", refs.all);
    if (rows.error) return json({ ok: false, code: "unavailable", message: "We couldn't check the media. Please try again." }, 503);
    const problem = assetProblem(gift.template_id as TemplateId, gift.content, (rows.data ?? []) as { id: string; kind: string; status: string }[]);
    if (problem) return json({ ok: false, code: "bad_media", message: problem }, 422);
  }

  // An entitlement for this experience: one already attached to this gift, otherwise an unused one.
  const ents = await who.db.from("entitlements").select("id, status, gift_id, template_id").eq("template_id", gift.template_id).in("status", ["unused", "attached", "consumed"]);
  if (ents.error) return json({ ok: false, code: "unavailable", message: "We couldn't check your entitlements. Please try again." }, 503);
  type Ent = { id: string; status: string; gift_id: string | null };
  const list = (ents.data ?? []) as Ent[];
  const ent = list.find((e) => e.gift_id === id) ?? list.find((e) => e.gift_id === null && (e.status === "unused" || e.status === "attached"));
  if (!ent) return json({ ok: false, code: "no_entitlement", message: "Publishing this experience needs a purchased or granted publish credit. None is available on your account, so nothing was published." }, 402);

  const slug = gift.slug ?? newSlug(); // a gift that was published before keeps its link (the database enforces it)
  const r = await admin.rpc("publish_gift_with_entitlement", { p_gift: id, p_entitlement: ent.id, p_slug: slug });
  if (r.error && /media is not available/i.test(r.error.message)) return json({ ok: false, code: "bad_media", message: "A photo, video or recording in this gift isn't available any more. Re-add it from My Media and try again. Nothing was published." }, 422);
  if (r.error) return json({ ok: false, code: "publish_failed", message: "We couldn't publish this gift. Nothing was changed. Please try again." }, 409);
  const vr = await admin.from("gifts").select("published_version_id").eq("id", id).maybeSingle();
  const ver = (vr.data as { published_version_id: string | null } | null)?.published_version_id ?? Date.now().toString();
  const again = !!gift.slug;
  await enqueueEmail({ template: again ? "gift_republished" : "gift_published", userId: who.user.id, dedupeKey: `${again ? "republished" : "published"}:${id}:${ver}`, payload: { giftName: String((gift.content as GiftContent).recipientName ? `For ${(gift.content as GiftContent).recipientName}` : "your gift").slice(0, 80), link: `${siteConfig.url}/g/${slug}` } });
  return json({ ok: true, slug, url: `/g/${slug}` });
}
