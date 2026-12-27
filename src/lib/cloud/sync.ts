"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createDraft, getDraft, getPhotoBlob, putPhotoBlob, saveDraftContent, listDrafts, listGuestDrafts, claimDraft, renameDraft } from "@/lib/storage/drafts";
import type { GiftContent } from "@/lib/templates/types";
import { CloudError } from "./errors";
import { createCloudGift, getCloudGift, saveCloudGift, toCloudContent, type CloudGift } from "./gifts";
import { BUCKET, deleteCloudPhoto, putCloudPhoto, signedUrls, sweepOrphans, type Uploader } from "./media";

/**
 * Local-first sync. The studio keeps working on this device exactly as before (instant, offline-capable). When the customer is signed in
 * and cloud saving is on, each local draft is linked to ONE cloud gift:
 *   - the first push creates the cloud gift (the local draft id is stored as `client_draft_id`, so importing twice cannot duplicate it);
 *   - later pushes are optimistic (they only succeed if the cloud copy is the one this device last saw);
 *   - a newer cloud copy is never overwritten: the push stops with a `conflict` and the customer chooses.
 */
const KEY = "giat:cloudlink:v1";
export interface Link { giftId: string; updatedAt: string; photos: Record<string, string> }
type Links = Record<string, Link>;
const ls = () => { try { return window.localStorage; } catch { return null; } };
const readLinks = (): Links => { try { const v = JSON.parse(ls()?.getItem(KEY) ?? "{}"); return v && typeof v === "object" ? (v as Links) : {}; } catch { return {}; } };
const writeLinks = (l: Links) => { try { ls()?.setItem(KEY, JSON.stringify(l)); } catch { /* storage blocked: sync simply has no memory */ } };
export const getLink = (localId: string): Link | null => readLinks()[localId] ?? null;
const setLink = (localId: string, l: Link) => writeLinks({ ...readLinks(), [localId]: l });
export const unlink = (localId: string) => { const l = readLinks(); delete l[localId]; writeLinks(l); };
export const localIdForGift = (giftId: string): string | null => Object.entries(readLinks()).find(([, l]) => l.giftId === giftId)?.[0] ?? null;

export type PushResult =
  | { ok: true; created: boolean; updatedAt: string }
  | { ok: false; reason: "conflict"; cloud: CloudGift }
  | { ok: false; reason: "locked" | "notfound" | "nodraft" };

export interface SyncDeps { db: SupabaseClient; upload: Uploader }

/** Uploads any local photo that the link does not know yet (first sync or a photo added while offline). */
async function pushPhotos(d: SyncDeps, localId: string, giftId: string, content: GiftContent, link: Link | null): Promise<Record<string, string>> {
  const paths: Record<string, string> = { ...(link?.photos ?? {}) };
  for (const p of content.photos) {
    if (paths[p.id]) continue;
    const blob = await getPhotoBlob(localId, p.id);
    if (blob) paths[p.id] = await putCloudPhoto(d.db, d.upload, giftId, p.id, blob);
  }
  for (const slot of Object.keys(paths)) if (!content.photos.some((p) => p.id === slot)) { await deleteCloudPhoto(d.db, giftId, slot).catch(() => {}); delete paths[slot]; }
  return paths;
}

export async function pushLocalDraft(d: SyncDeps, localId: string): Promise<PushResult> {
  const local = getDraft(localId);
  if (!local) return { ok: false, reason: "nodraft" };
  let link = getLink(localId);
  if (!link) {
    const { gift, created } = await createCloudGift(d.db, { templateId: local.meta.templateId, name: local.meta.name, content: local.content, clientDraftId: localId });
    link = { giftId: gift.id, updatedAt: gift.updatedAt, photos: {} };
    if (!created) {
      // This draft was imported before (other browser, or the link was lost). Never overwrite a cloud copy that changed since.
      setLink(localId, link);
      const cloudMedia = Object.fromEntries(gift.content.photos.flatMap((p) => (p.path ? [[p.id, p.path]] : [])));
      link = { ...link, photos: cloudMedia };
      setLink(localId, link);
      return { ok: false, reason: "conflict", cloud: gift };
    }
    link.photos = await pushPhotos(d, localId, gift.id, local.content, link);
    const saved = await saveCloudGift(d.db, gift.id, { content: toCloudContent(local.content, link.photos) }, gift.updatedAt);
    if (!saved.ok) return saved.reason === "conflict" && saved.cloud ? { ok: false, reason: "conflict", cloud: saved.cloud } : { ok: false, reason: saved.reason as "locked" | "notfound" };
    setLink(localId, { ...link, updatedAt: saved.updatedAt });
    return { ok: true, created: true, updatedAt: saved.updatedAt };
  }
  const photos = await pushPhotos(d, localId, link.giftId, local.content, link);
  const res = await saveCloudGift(d.db, link.giftId, { content: toCloudContent(local.content, photos), name: local.meta.name }, link.updatedAt);
  if (!res.ok) { setLink(localId, { ...link, photos }); return res.reason === "conflict" && res.cloud ? { ok: false, reason: "conflict", cloud: res.cloud } : { ok: false, reason: res.reason as "locked" | "notfound" }; }
  setLink(localId, { giftId: link.giftId, updatedAt: res.updatedAt, photos });
  await sweepOrphans(d.db, link.giftId, Object.values(photos)).catch(() => {});
  return { ok: true, created: false, updatedAt: res.updatedAt };
}

/**
 * Conflict option: keep THIS device's version as a brand-new cloud draft. The existing cloud gift is never read-modified, never written
 * and never replaced; the local draft is simply re-linked to the new copy so later saves go there. Returns the new cloud gift id.
 */
export async function keepLocalAsNewCloudDraft(d: SyncDeps, localId: string): Promise<{ giftId: string; updatedAt: string }> {
  const local = getDraft(localId);
  if (!local) throw new CloudError("notfound", "This draft is no longer on this device.");
  const rand = (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}${Math.random()}`).replace(/[^a-z0-9]/gi, "").slice(0, 16);
  const { gift, created } = await createCloudGift(d.db, { templateId: local.meta.templateId, name: `${local.meta.name} (from this device)`, content: local.content, clientDraftId: `kl-${rand}` });
  if (!created) throw new CloudError("unknown", "Couldn't create a separate copy. Nothing was changed.");
  const photos = await pushPhotos(d, localId, gift.id, local.content, null);
  const saved = await saveCloudGift(d.db, gift.id, { content: toCloudContent(local.content, photos) }, gift.updatedAt);
  if (!saved.ok) throw new CloudError("unknown", "The copy was created but could not be completed. Your other cloud version is untouched.");
  setLink(localId, { giftId: gift.id, updatedAt: saved.updatedAt, photos });
  return { giftId: gift.id, updatedAt: saved.updatedAt };
}

/** Photo events from the studio (immediate, so the gift shows the photo on other devices without waiting for text autosave). */
export async function pushPhotoAdded(d: SyncDeps, localId: string, slotId: string, blob: Blob): Promise<void> {
  const link = getLink(localId); if (!link) return; // not linked yet: the first push uploads it
  try {
    const path = await putCloudPhoto(d.db, d.upload, link.giftId, slotId, blob);
    setLink(localId, { ...link, photos: { ...getLink(localId)?.photos, [slotId]: path } });
  } catch (e) {
    // Forget the stale cloud path so the next text sync re-uploads the local photo instead of assuming it is already there.
    const photos = { ...link.photos }; delete photos[slotId];
    setLink(localId, { ...link, photos });
    throw e;
  }
}
export async function pushPhotoRemoved(d: SyncDeps, localId: string, slotId: string): Promise<void> {
  const link = getLink(localId); if (!link) return;
  await deleteCloudPhoto(d.db, link.giftId, slotId);
  const photos = { ...link.photos }; delete photos[slotId];
  setLink(localId, { ...link, photos });
}

/** Downloads a cloud gift onto this device as an ordinary local draft (with its photos) and links them. Returns the local draft id. */
export async function pullCloudGift(db: SupabaseClient, giftId: string, opts: { replaceLocalId?: string } = {}): Promise<string> {
  const g = await getCloudGift(db, giftId);
  const paths = g.content.photos.flatMap((p) => (p.path ? [p.path] : []));
  const urls = await signedUrls(db, paths, 600);
  const content: GiftContent = { ...g.content, photos: g.content.photos.map(({ id, caption, fit, focus, zoom, noSample, assetId }) => ({ id, caption, ...(fit ? { fit } : {}), ...(focus ? { focus } : {}), ...(zoom && zoom > 1 ? { zoom } : {}), ...(noSample ? { noSample } : {}), ...(assetId ? { assetId } : {}) })) };
  let localId = opts.replaceLocalId ?? localIdForGift(giftId);
  if (localId && getDraft(localId)) { if (saveDraftContent(localId, content) !== "ok") throw new CloudError("unknown", "This device is out of storage space."); renameDraft(localId, g.name); }
  else { localId = createDraft(g.templateId, content, g.name); if (!localId) throw new CloudError("unknown", "Your browser blocked saving on this device."); }
  const photoPaths: Record<string, string> = {};
  for (const p of g.content.photos) {
    if (!p.path || !urls[p.path]) continue;
    try {
      const r = await fetch(urls[p.path]!);
      if (!r.ok) continue;
      await putPhotoBlob(localId, p.id, await r.blob());
      photoPaths[p.id] = p.path;
    } catch { throw new CloudError("network"); }
  }
  setLink(localId, { giftId, updatedAt: g.updatedAt, photos: photoPaths });
  return localId;
}

export interface ImportSummary { imported: number; alreadyInCloud: number; conflicts: number; failed: number }
/** Deliberate, user-triggered migration of every local draft. Idempotent: running it twice imports nothing twice. */
/**
 * Explicit import of guest drafts the customer has CHOSEN (ids come from a confirmation step). Each one is first claimed for the signed-in
 * account and then uploaded; nothing is ever imported without that confirmation and nothing on this device is deleted.
 */
export async function importAllLocalDrafts(d: SyncDeps, ids: string[], onProgress?: (done: number, total: number) => void): Promise<ImportSummary> {
  const guest = new Set(listGuestDrafts().filter((m) => m.status === "draft").map((m) => m.id));
  const all = ids.filter((id) => guest.has(id) || listDrafts().some((m) => m.id === id)).map((id) => ({ id }));
  for (const m of all) if (guest.has(m.id)) claimDraft(m.id);
  const out: ImportSummary = { imported: 0, alreadyInCloud: 0, conflicts: 0, failed: 0 };
  let n = 0;
  for (const m of all) {
    try {
      const had = !!getLink(m.id);
      const r = await pushLocalDraft(d, m.id);
      if (r.ok && r.created) out.imported++;
      else if (r.ok && had) out.alreadyInCloud++;
      else if (!r.ok && r.reason === "conflict") out.conflicts++;
      else if (!r.ok) out.failed++;
      else out.alreadyInCloud++;
    } catch { out.failed++; }
    onProgress?.(++n, all.length);
  }
  return out;
}
export { BUCKET };
