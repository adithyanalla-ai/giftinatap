import { randomBytes } from "node:crypto";
import type { GiftContent, TemplateId } from "@/lib/templates/types";
import { validateAttachments } from "@/lib/media/chapters";

/** Unguessable public slug: 18 random bytes, base64url (24 chars, 144 bits). Always matches ^[A-Za-z0-9_-]{8,64}$. */
export const newSlug = () => randomBytes(18).toString("base64url");

/**
 * Gift content is customer-controlled JSON, so a photo `path` inside it cannot be trusted. Every path must (1) sit under this gift's own
 * folder `<owner>/<gift>/` with no traversal, and (2) be backed by a gift_media row of this same gift. Returns the offending paths.
 */
export function badPhotoPaths(ownerId: string, giftId: string, content: GiftContent, mediaPaths: string[]): string[] {
  const prefix = `${ownerId}/${giftId}/`;
  const allowed = new Set(mediaPaths);
  return content.photos.flatMap((p) => (p.path === undefined || p.path === "" ? [] : [p.path])).filter((path) => !(typeof path === "string" && path.startsWith(prefix) && !path.includes("..") && !path.includes("//") && allowed.has(path)));
}

/** A gift needs the customer's own photographs only where the template has slots they filled; sample art is never published. */
export const photoPaths = (c: GiftContent) => c.photos.flatMap((p) => (p.path ? [p.path] : []));

/* ---------- V5.4: media references inside gift content ---------- */

export { contentAssetRefs } from "@/lib/media/refs";
import { contentAssetRefs } from "@/lib/media/refs";
export type { AssetRefs } from "@/lib/media/refs";

/**
 * Pre-publish check of media against the owner's own library rows. Returns a customer-safe message, or null when everything is in order.
 * (The database repeats the existence/ownership/ready check when the snapshot is created, so this is for a clear message, not the only gate.)
 */
export function assetProblem(templateId: TemplateId, c: GiftContent, rows: { id: string; kind: string; status: string }[]): string | null {
  const rules = validateAttachments(templateId, c.media);
  if (rules.length) return rules[0]!;
  const refs = contentAssetRefs(c);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const want = (ids: string[], kinds: string[]) => ids.every((i) => { const r = byId.get(i); return !!r && r.status === "ready" && kinds.includes(r.kind); });
  const kindsOf = (m: { kind: string }) => [m.kind];
  const mediaOk = (c.media ?? []).every((m) => want([m.assetId], kindsOf(m)));
  if (!mediaOk || !want(refs.photos, ["image"]) || !want(refs.posters, ["image"])) return "A photo, video or recording in this gift is missing from My Media or isn't ready. Re-add it in the studio and try again.";
  return null;
}
