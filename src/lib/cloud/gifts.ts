import type { SupabaseClient } from "@supabase/supabase-js";
import { sanitizeGiftContent } from "@/lib/media/policy";
import type { GiftContent, PhotoSlot, TemplateId } from "@/lib/templates/types";
import { CloudError, mapError } from "./errors";

/**
 * Customer-owned gift records. Every function takes a USER-SCOPED client (the signed-in customer's session), so row-level
 * security and the column grants from migrations 0004-0006 decide what is allowed. Nothing here uses the service key.
 */
export type CloudStatus = "draft" | "published" | "unpublished" | "archived";
export interface CloudGift {
  id: string; templateId: TemplateId; name: string; slug: string | null; status: CloudStatus; content: GiftContent;
  expiresAt: string | null; createdAt: string; updatedAt: string; publishedAt: string | null; clientDraftId: string | null;
}
const COLS = "id, template_id, name, slug, status, content, expires_at, created_at, updated_at, published_at, client_draft_id";
type Row = { id: string; template_id: TemplateId; name: string; slug: string | null; status: CloudStatus; content: GiftContent; expires_at: string | null; created_at: string; updated_at: string; published_at: string | null; client_draft_id: string | null };
const fromRow = (r: Row): CloudGift => ({ id: r.id, templateId: r.template_id, name: r.name, slug: r.slug, status: r.status, content: sanitizeGiftContent(r.content), expiresAt: r.expires_at, createdAt: r.created_at, updatedAt: r.updated_at, publishedAt: r.published_at, clientDraftId: r.client_draft_id });

/** Content as stored in the cloud: no blob/object URLs and no sample art; photos keep slot id, caption, framing and (cloud) storage path. */
export function toCloudContent(c0: GiftContent, pathBySlot: Record<string, string> = {}): GiftContent {
  const c = sanitizeGiftContent(c0); // V6.0.1: never write music or audio attachments to the account
  return {
    ...c,
    photos: c.photos.map((p): PhotoSlot => {
      const path = pathBySlot[p.id] ?? p.path;
      return { id: p.id, caption: p.caption, ...(p.fit ? { fit: p.fit } : {}), ...(p.focus ? { focus: p.focus } : {}), ...(p.zoom && p.zoom > 1 ? { zoom: p.zoom } : {}), ...(p.noSample ? { noSample: true } : {}), ...(path ? { path } : {}), ...(p.assetId ? { assetId: p.assetId } : {}) };
    }),
    ...(c.media?.length ? { media: c.media.map(({ id, assetId, kind, chapter, title, posterAssetId }) => ({ id, assetId, kind, chapter, title, ...(posterAssetId ? { posterAssetId } : {}) })) } : { media: undefined }),
  };
}

export async function currentUserId(db: SupabaseClient): Promise<string> {
  const { data, error } = await db.auth.getUser();
  if (error || !data.user) throw new CloudError("unauthenticated");
  return data.user.id;
}
const fail = (e: unknown): never => { throw mapError(e); };

export async function listCloudGifts(db: SupabaseClient): Promise<CloudGift[]> {
  // Explicit owner filter: administrators can read every gift through their admin policy, but THEIR gift library only ever shows their own.
  const owner = await currentUserId(db);
  const { data, error } = await db.from("gifts").select(COLS).eq("owner_id", owner).order("updated_at", { ascending: false }).limit(200);
  if (error) fail(error);
  return (data as Row[]).map(fromRow);
}
export async function getCloudGift(db: SupabaseClient, id: string): Promise<CloudGift> {
  const owner = await currentUserId(db);
  const { data, error } = await db.from("gifts").select(COLS).eq("id", id).eq("owner_id", owner).maybeSingle();
  if (error) fail(error);
  if (!data) throw new CloudError("notfound");
  return fromRow(data as Row);
}

export interface CreateInput { templateId: TemplateId; name: string; content: GiftContent; clientDraftId?: string }
/** Creates a draft. A repeated `clientDraftId` (local-to-cloud import) returns the EXISTING gift instead of a duplicate. */
export async function createCloudGift(db: SupabaseClient, input: CreateInput): Promise<{ gift: CloudGift; created: boolean }> {
  const owner = await currentUserId(db);
  const name = input.name.trim().slice(0, 80) || "Untitled gift";
  const { data, error } = await db.from("gifts").insert({ owner_id: owner, template_id: input.templateId, name, content: toCloudContent(input.content), ...(input.clientDraftId ? { client_draft_id: input.clientDraftId } : {}) }).select(COLS).single();
  if (!error) return { gift: fromRow(data as Row), created: true };
  const e = mapError(error);
  if (e.code === "duplicate" && input.clientDraftId) {
    const { data: ex, error: e2 } = await db.from("gifts").select(COLS).eq("client_draft_id", input.clientDraftId).maybeSingle();
    if (!e2 && ex) return { gift: fromRow(ex as Row), created: false };
  }
  throw e;
}

export type SaveOutcome = { ok: true; updatedAt: string } | { ok: false; reason: "conflict" | "locked" | "notfound"; cloud?: CloudGift };
/**
 * Optimistic save: only succeeds if the cloud row still has the `updated_at` this device last saw, so an older local copy can never
 * overwrite a newer cloud draft. On conflict the newer cloud version is returned for the user to choose; nothing is overwritten.
 */
export async function saveCloudGift(db: SupabaseClient, id: string, patch: { content?: GiftContent; name?: string }, expectedUpdatedAt: string): Promise<SaveOutcome> {
  const body: Record<string, unknown> = {};
  if (patch.content) body.content = patch.content;
  if (patch.name !== undefined) { const n = patch.name.trim().slice(0, 80); if (!n) throw new CloudError("invalid", "Give the gift a name."); body.name = n; }
  const { data, error } = await db.from("gifts").update(body).eq("id", id).eq("updated_at", expectedUpdatedAt).select("updated_at");
  if (error) fail(error);
  if (data && data.length === 1) return { ok: true, updatedAt: (data[0] as { updated_at: string }).updated_at };
  const cur = await db.from("gifts").select(COLS).eq("id", id).maybeSingle();
  if (cur.error) fail(cur.error);
  if (!cur.data) return { ok: false, reason: "notfound" };
  const g = fromRow(cur.data as Row);
  return { ok: false, reason: g.status === "published" ? "locked" : "conflict", cloud: g };
}

export const renameCloudGift = async (db: SupabaseClient, g: Pick<CloudGift, "id" | "updatedAt">, name: string) => saveCloudGift(db, g.id, { name }, g.updatedAt);

/** Archive / restore. Owners may only set draft, unpublished or archived; "published" is reachable only through the protected publish function. */
export async function setCloudStatus(db: SupabaseClient, id: string, status: "draft" | "archived" | "unpublished"): Promise<void> {
  const { data, error } = await db.from("gifts").update({ status }).eq("id", id).select("id");
  if (error) fail(error);
  if (!data?.length) throw new CloudError("locked");
}
export async function deleteCloudGift(db: SupabaseClient, id: string, removeObjects: (paths: string[]) => Promise<void>): Promise<void> {
  const media = await db.from("gift_media").select("storage_path").eq("gift_id", id);
  if (media.error) fail(media.error);
  const paths = (media.data ?? []).map((m: { storage_path: string }) => m.storage_path);
  const { data, error } = await db.from("gifts").delete().eq("id", id).select("id");
  if (error) fail(error);
  if (!data?.length) throw new CloudError("notfound");
  if (paths.length) await removeObjects(paths).catch(() => { /* gift is gone; leftover objects are removed by the orphan sweep */ });
}
