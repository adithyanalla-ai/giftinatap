import "server-only";
import { adminSupabase } from "@/lib/supabase/admin";
import { SLUG_RE, type GiftRepository } from "@/lib/gifts/repository";
import type { RecipientResult } from "@/lib/gifts/types";
import type { GiftContent, TemplateId } from "@/lib/templates/types";
import type { MediaAttachment } from "@/lib/media/chapters";
import { contentAssetRefs } from "@/lib/server/publish";
import { sanitizeGiftContent } from "@/lib/media/policy";

const BUCKET = "gift-media";
const SIGNED_SECONDS = 3600;
const LIBRARY = "media-library";

/**
 * Recipient resolution. Anonymous visitors have NO database access; this server code is the only door, and it exposes exactly one thing:
 * the published, unexpired SNAPSHOT of the gift whose unguessable slug was asked for. The snapshot (not the editable draft) is served, so
 * what the sender approved is what the recipient sees. Photos are private objects: each is checked against the gift's own folder and
 * handed out as a short-lived signed URL, never a public path.
 */
export const supabaseRepository: GiftRepository = {
  kind: "supabase",
  listGifts: async () => [],
  listOrders: async () => [],
  listResponses: async () => [],
  async getRecipientGift(slug): Promise<RecipientResult> {
    if (!SLUG_RE.test(slug)) return { ok: false, reason: "invalid" };
    const admin = adminSupabase();
    if (!admin) return { ok: false, reason: "unconfigured" };
    const g = await admin.from("gifts").select("id, owner_id, template_id, status, expires_at, published_version_id").eq("slug", slug).maybeSingle();
    if (g.error) return { ok: false, reason: "network" };
    const gift = g.data as { id: string; owner_id: string; template_id: TemplateId; status: string; expires_at: string | null; published_version_id: string | null } | null;
    if (!gift) return { ok: false, reason: "not_found" };
    if (gift.status === "unpublished") return { ok: false, reason: "unpublished" };
    if (gift.status !== "published" || !gift.published_version_id) return { ok: false, reason: "not_found" }; // drafts/archived are indistinguishable from "no such link"
    if (gift.expires_at && new Date(gift.expires_at).getTime() <= Date.now()) return { ok: false, reason: "expired" };
    const v = await admin.from("gift_versions").select("content, template_id").eq("id", gift.published_version_id).eq("gift_id", gift.id).maybeSingle();
    if (v.error) return { ok: false, reason: "network" };
    const ver = v.data as { content: GiftContent; template_id: TemplateId } | null;
    if (!ver) return { ok: false, reason: "network" };

    const prefix = `${gift.owner_id}/${gift.id}/`;
    const ok = (p?: string) => !!p && p.startsWith(prefix) && !p.includes("..") && !p.includes("//");
    const wanted = ver.content.photos.flatMap((p) => (ok(p.path) ? [p.path!] : []));
    const urls: Record<string, string> = {};
    if (wanted.length) {
      const s = await admin.storage.from(BUCKET).createSignedUrls(wanted, SIGNED_SECONDS);
      if (s.error) return { ok: false, reason: "network" };
      for (const r of s.data ?? []) if (r.path && r.signedUrl) urls[r.path] = r.signedUrl;
    }
    // Library media: ONLY assets recorded for THIS published version may be served (gift_version_assets, written when the snapshot was
    // created), so a recipient can never reach anything else in the customer's library, and an asset the sender did not include has no route.
    const refs = contentAssetRefs(sanitizeGiftContent(ver.content));
    const served = new Map<string, { kind: string; mime: string; path: string; seconds: number | null }>();
    if (refs.all.length) {
      const va = await admin.from("gift_version_assets").select("asset_id").eq("version_id", gift.published_version_id).in("asset_id", refs.all);
      if (va.error) return { ok: false, reason: "network" };
      const allowed = ((va.data ?? []) as { asset_id: string }[]).map((r) => r.asset_id);
      if (allowed.length) {
        const ar = await admin.from("media_assets").select("id, kind, mime, storage_path, duration_seconds").in("id", allowed).eq("owner_id", gift.owner_id).eq("status", "ready");
        if (ar.error) return { ok: false, reason: "network" };
        const rows = (ar.data ?? []) as { id: string; kind: string; mime: string; storage_path: string; duration_seconds: number | string | null }[];
        const ok2 = rows.filter((r) => r.storage_path.startsWith(`${gift.owner_id}/`) && !r.storage_path.includes(".."));
        const s = ok2.length ? await admin.storage.from(LIBRARY).createSignedUrls(ok2.map((r) => r.storage_path), SIGNED_SECONDS) : { data: [], error: null };
        if (s.error) return { ok: false, reason: "network" };
        const signed = new Map((s.data ?? []).flatMap((x) => (x.path && x.signedUrl ? [[x.path, x.signedUrl] as const] : [])));
        for (const r of ok2) { const u = signed.get(r.storage_path); if (u) served.set(r.id, { kind: r.kind, mime: r.mime, path: u, seconds: r.duration_seconds == null ? null : Number(r.duration_seconds) }); }
      }
    }
    const photos = ver.content.photos.map((p) => {
      const { path, assetId, ...rest } = p;
      const lib = assetId ? served.get(assetId) : undefined;
      if (lib && lib.kind === "image") return { ...rest, src: lib.path };
      return path && urls[path] ? { ...rest, src: urls[path] } : { ...rest, src: undefined }; // a path that fails the prefix check is dropped, never served
    });
    const media: MediaAttachment[] = (ver.content.media ?? []).filter((m) => m.kind === "video").map((m) => { // V6.0.1: legacy audio attachments in older snapshots are never served
      const a = served.get(m.assetId); const poster = m.posterAssetId ? served.get(m.posterAssetId) : undefined;
      const good = !!a && a.kind === m.kind;   // the asset must still be the kind the sender attached
      return { id: m.id, assetId: "", kind: m.kind, chapter: m.chapter, title: m.title, ...(good ? { src: a!.path, mime: a!.mime, ...(a!.seconds ? { durationSeconds: a!.seconds } : {}) } : {}), ...(good && poster?.kind === "image" ? { posterSrc: poster.path } : {}) };
    });
    const { media: _drop, ...restContent } = sanitizeGiftContent(ver.content); void _drop; // also drops the legacy music field
    return { ok: true, gift: { templateId: ver.template_id, content: { ...restContent, photos, ...(media.length ? { media } : {}) } } };
  },
};
