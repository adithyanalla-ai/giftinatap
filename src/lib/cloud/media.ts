import type { SupabaseClient } from "@supabase/supabase-js";
import { CloudError, mapError } from "./errors";
import { currentUserId } from "./gifts";

export const BUCKET = "gift-media";
export const MEDIA_LIMIT_BYTES = 5 * 1024 * 1024;
export const MEDIA_TYPES = ["image/webp", "image/jpeg", "image/png"] as const;
const EXT: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" };

export function validateMedia(blob: Blob): CloudError | null {
  if (!(MEDIA_TYPES as readonly string[]).includes(blob.type)) return new CloudError("type");
  if (blob.size <= 0 || blob.size > MEDIA_LIMIT_BYTES) return new CloudError("too_large");
  return null;
}
const token = () => { const b = new Uint8Array(6); crypto.getRandomValues(b); return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join(""); };
/** `<owner>/<gift>/<slot>-<token>.<ext>`: the exact shape the database constraint `gift_media_path_owned` and the storage policy require. */
export const mediaPath = (owner: string, gift: string, slot: string, mime: string) => `${owner}/${gift}/${slot.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40) || "slot"}-${token()}.${EXT[mime] ?? "webp"}`;

export type Uploader = (path: string, blob: Blob, onProgress?: (fraction: number) => void, signal?: AbortSignal) => Promise<void>;

/** Real upload progress needs XHR (fetch has no upload progress). Authenticated with the customer's own access token. */
export function xhrUploader(db: SupabaseClient, baseUrl: string, publishableKey: string): Uploader {
  return async (path, blob, onProgress, signal) => {
    const { data } = await db.auth.getSession();
    const jwt = data.session?.access_token;
    if (!jwt) throw new CloudError("unauthenticated");
    await new Promise<void>((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open("POST", `${baseUrl}/storage/v1/object/${BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`);
      x.setRequestHeader("Authorization", `Bearer ${jwt}`);
      x.setRequestHeader("apikey", publishableKey);
      x.setRequestHeader("Content-Type", blob.type);
      x.setRequestHeader("x-upsert", "false");
      x.setRequestHeader("cache-control", "max-age=3600");
      x.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
      x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(mapError({ status: x.status, message: x.responseText.slice(0, 200) })));
      x.onerror = () => reject(new CloudError("network"));
      x.ontimeout = () => reject(new CloudError("network"));
      x.timeout = 60_000;
      x.onabort = () => reject(Object.assign(new Error("cancelled"), { name: "AbortError" }));
      if (signal) { if (signal.aborted) return reject(Object.assign(new Error("cancelled"), { name: "AbortError" })); signal.addEventListener("abort", () => x.abort(), { once: true }); }
      x.send(blob);
    });
  };
}

export const removeObjects = (db: SupabaseClient) => async (paths: string[]) => {
  if (!paths.length) return;
  const { error } = await db.storage.from(BUCKET).remove(paths);
  if (error) throw mapError(error);
};

/**
 * Uploads (or replaces) one photo. Order matters for safety: upload the new object, then write the media row, then remove the old object.
 * If the row write fails the new object is removed again, so a failed attempt leaves nothing orphaned. Returns the new storage path.
 */
export async function putCloudPhoto(db: SupabaseClient, upload: Uploader, giftId: string, slotId: string, blob: Blob, onProgress?: (f: number) => void, signal?: AbortSignal): Promise<string> {
  const bad = validateMedia(blob); if (bad) throw bad;
  const owner = await currentUserId(db);
  const path = mediaPath(owner, giftId, slotId, blob.type);
  const prior = await db.from("gift_media").select("id, storage_path").eq("gift_id", giftId).eq("slot_id", slotId).maybeSingle();
  if (prior.error) throw mapError(prior.error);
  await upload(path, blob, onProgress, signal);
  const row = { gift_id: giftId, owner_id: owner, slot_id: slotId, storage_path: path, bytes: blob.size, mime: blob.type };
  const w = prior.data ? await db.from("gift_media").update({ storage_path: path, bytes: blob.size, mime: blob.type }).eq("id", (prior.data as { id: string }).id) : await db.from("gift_media").insert(row);
  if (w.error) { await removeObjects(db)([path]).catch(() => {}); throw mapError(w.error); }
  if (prior.data) await removeObjects(db)([(prior.data as { storage_path: string }).storage_path]).catch(() => { /* orphan sweep */ });
  return path;
}

export async function deleteCloudPhoto(db: SupabaseClient, giftId: string, slotId: string): Promise<void> {
  const row = await db.from("gift_media").select("id, storage_path").eq("gift_id", giftId).eq("slot_id", slotId).maybeSingle();
  if (row.error) throw mapError(row.error);
  if (!row.data) return;
  const del = await db.from("gift_media").delete().eq("id", (row.data as { id: string }).id);
  if (del.error) throw mapError(del.error);
  await removeObjects(db)([(row.data as { storage_path: string }).storage_path]).catch(() => { /* orphan sweep */ });
}

/** Signed URLs for the OWNER's own photos (editing, dashboard). Recipient access is minted server-side from the snapshot instead. */
export async function signedUrls(db: SupabaseClient, paths: string[], seconds = 3600): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data, error } = await db.storage.from(BUCKET).createSignedUrls(paths, seconds);
  if (error) throw mapError(error);
  const out: Record<string, string> = {};
  for (const d of data ?? []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
  return out;
}

/**
 * Orphan sweep for one gift: removes storage objects (and rows) that the gift's content no longer references. Safe because a gift's
 * editable content is never the published snapshot (published gifts cannot be edited, and a snapshot is only served while published).
 */
export async function sweepOrphans(db: SupabaseClient, giftId: string, referenced: string[]): Promise<number> {
  const rows = await db.from("gift_media").select("id, storage_path").eq("gift_id", giftId);
  if (rows.error) throw mapError(rows.error);
  const keep = new Set(referenced);
  const stale = (rows.data ?? []).filter((r: { storage_path: string }) => !keep.has(r.storage_path));
  if (!stale.length) return 0;
  await db.from("gift_media").delete().in("id", stale.map((r: { id: string }) => r.id));
  await removeObjects(db)(stale.map((r: { storage_path: string }) => r.storage_path)).catch(() => {});
  return stale.length;
}
