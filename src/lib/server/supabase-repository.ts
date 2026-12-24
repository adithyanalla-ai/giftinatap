import "server-only";
import { adminSupabase } from "@/lib/supabase/admin";
import { SLUG_RE, type GiftRepository } from "@/lib/gifts/repository";
import type { RecipientResult } from "@/lib/gifts/types";
import type { GiftContent, TemplateId } from "@/lib/templates/types";

const BUCKET = "gift-media";
const SIGNED_SECONDS = 3600;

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
    const photos = ver.content.photos.map((p) => {
      const { path, ...rest } = p;
      return path && urls[path] ? { ...rest, src: urls[path] } : { ...rest, src: undefined }; // a path that fails the prefix check is dropped, never served
    });
    return { ok: true, gift: { templateId: ver.template_id, content: { ...ver.content, photos } } };
  },
};
