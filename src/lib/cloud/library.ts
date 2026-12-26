"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CloudError, mapError } from "./errors";
import { currentUserId } from "./gifts";
import { EXT, KIND_LIMITS, candidateMime, displayName, kindOfMime, tooLargeMessage, type MediaKind } from "@/lib/media/limits";
import { validateMediaFile } from "@/lib/media/sniff";

export const LIBRARY_BUCKET = "media-library";

export interface MediaAsset {
  id: string; kind: MediaKind; source: "upload" | "recording" | "capture"; name: string; mime: string; bytes: number;
  status: "pending" | "ready"; durationSeconds: number | null; createdAt: string; path: string;
}
export interface MediaUsage { used: number; quota: number; libraryBytes: number; giftPhotoBytes: number; assets: number; maxAssets: number; byKind: Partial<Record<MediaKind, { count: number; bytes: number }>> }
export interface LibraryDeps { db: SupabaseClient; baseUrl: string; key: string }

const COLS = "id, kind, source, name, mime, bytes, status, duration_seconds, created_at, storage_path";
type Row = { id: string; kind: MediaKind; source: MediaAsset["source"]; name: string; mime: string; bytes: number | string; status: "pending" | "ready"; duration_seconds: number | string | null; created_at: string; storage_path: string };
const fromRow = (r: Row): MediaAsset => ({ id: r.id, kind: r.kind, source: r.source, name: r.name, mime: r.mime, bytes: Number(r.bytes), status: r.status, durationSeconds: r.duration_seconds == null ? null : Number(r.duration_seconds), createdAt: r.created_at, path: r.storage_path });

/**
 * The database raises deliberate, customer-safe sentences for limits and in-use media. Only those known phrases are shown; any other
 * database text is replaced by a generic message (raw database text is never displayed).
 */
const KNOWN: [RegExp, string][] = [
  [/storage quota exceeded/i, "That file would take your account over its storage limit. Delete something you no longer need, or choose a smaller file."],
  [/too many uploads/i, "You've added a lot of media in a short time. Please wait a little and try again."],
  [/media item limit reached/i, "Your library has reached its item limit. Delete something you no longer need first."],
  [/attached to a gift/i, "This media is used in one of your gifts. Remove it from the gift first."],
  [/part of a published gift/i, "This media is part of a published gift. Unpublish that gift first."],
  [/same kind of media/i, "A replacement must be the same kind of media (image, video or audio)."],
  [/media is not available/i, "A video, recording or image in this gift isn't available any more. Re-add it from My Media."],
];
export function mapMediaError(e: unknown): CloudError {
  if (e instanceof CloudError) return e;
  const msg = String((e as { message?: string } | null)?.message ?? "");
  for (const [re, text] of KNOWN) if (re.test(msg)) return new CloudError("invalid", text);
  return mapError(e);
}

export async function listAssets(db: SupabaseClient): Promise<MediaAsset[]> {
  const { data, error } = await db.from("media_assets").select(COLS).order("created_at", { ascending: false }).limit(500);
  if (error) throw mapMediaError(error);
  return ((data ?? []) as Row[]).map(fromRow);
}
export async function getUsage(db: SupabaseClient): Promise<MediaUsage> {
  const { data, error } = await db.rpc("my_media_usage");
  if (error) throw mapMediaError(error);
  const u = data as { used: number; quota: number; library_bytes: number; gift_photo_bytes: number; assets: number; max_assets: number; by_kind: MediaUsage["byKind"] };
  return { used: Number(u.used), quota: Number(u.quota), libraryBytes: Number(u.library_bytes), giftPhotoBytes: Number(u.gift_photo_bytes), assets: Number(u.assets), maxAssets: Number(u.max_assets), byKind: u.by_kind ?? {} };
}
export async function renameAsset(db: SupabaseClient, id: string, name: string): Promise<void> {
  const n = name.trim();
  if (!n || [...n].length > 120) throw new CloudError("invalid", "Please enter a name between 1 and 120 characters.");
  const { error, data } = await db.from("media_assets").update({ name: n }).eq("id", id).select("id");
  if (error) throw mapMediaError(error);
  if (!data?.length) throw new CloudError("notfound", "We couldn't find that item.");
}
export async function deleteAsset(db: SupabaseClient, id: string): Promise<void> {
  const { data, error } = await db.rpc("delete_media_asset", { p_asset: id });
  if (error) throw mapMediaError(error);
  // The row is gone, so the object is now an orphan the customer may remove; if this fails the scheduled sweep removes it.
  if (typeof data === "string") await db.storage.from(LIBRARY_BUCKET).remove([data]).catch(() => {});
}

/** Short-lived signed URLs for the OWNER's own library objects (preview in My Media and the studio). */
export async function signedLibraryUrls(db: SupabaseClient, paths: string[], seconds = 900): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data, error } = await db.storage.from(LIBRARY_BUCKET).createSignedUrls(paths, seconds);
  if (error) throw mapMediaError(error);
  const out: Record<string, string> = {};
  for (const d of data ?? []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
  return out;
}

const tok = () => { const b = new Uint8Array(4); crypto.getRandomValues(b); return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join(""); };
export const libraryPath = (owner: string, id: string, mime: string, replacement = false) => `${owner}/${id}${replacement ? `-${tok()}` : ""}.${EXT[mime] ?? "bin"}`;

function putObject(d: LibraryDeps, path: string, blob: Blob, mime: string, onProgress?: (f: number) => void): Promise<void> {
  return d.db.auth.getSession().then(({ data }) => {
    const jwt = data.session?.access_token; if (!jwt) throw new CloudError("unauthenticated");
    return new Promise<void>((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open("POST", `${d.baseUrl}/storage/v1/object/${LIBRARY_BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`);
      x.setRequestHeader("Authorization", `Bearer ${jwt}`); x.setRequestHeader("apikey", d.key);
      x.setRequestHeader("Content-Type", mime); x.setRequestHeader("x-upsert", "false"); x.setRequestHeader("cache-control", "max-age=3600");
      x.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
      x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(mapMediaError({ status: x.status, message: x.responseText.slice(0, 200) })));
      x.onerror = () => reject(new CloudError("network")); x.ontimeout = () => reject(new CloudError("network"));
      x.timeout = 180_000; x.send(blob);
    });
  });
}

async function verifyOnServer(id: string): Promise<void> {
  let r: Response;
  try { r = await fetch(`/api/media/${id}/verify`, { method: "POST", cache: "no-store" }); } catch { throw new CloudError("network"); }
  if (r.ok) return;
  const body = (await r.json().catch(() => null)) as { message?: string } | null;
  if (r.status === 401) throw new CloudError("unauthenticated");
  throw new CloudError("invalid", body?.message ?? "That file couldn't be verified.");
}

/** Client-side pre-check (the server and database repeat it): declared type, size and the file's real first bytes. */
export async function precheck(blob: Blob, fileName: string): Promise<{ mime: string; kind: MediaKind }> {
  const mime = candidateMime(fileName, blob.type);
  const kind = kindOfMime(mime);
  if (!kind) throw new CloudError("type", "That file type isn't supported. Use JPEG, PNG or WebP images, MP4 or WebM video, or MP3, M4A or WAV audio.");
  if (blob.size > KIND_LIMITS[kind].maxBytes) throw new CloudError("too_large", tooLargeMessage(kind));
  const head = new Uint8Array(await blob.slice(0, 64).arrayBuffer());
  const v = validateMediaFile({ declaredMime: mime, bytes: blob.size, head });
  if (!v.ok) throw new CloudError(v.code === "too_large" ? "too_large" : v.code === "type" ? "type" : "invalid", v.message);
  return { mime: v.mime, kind: v.kind };
}

export interface UploadOpts { name?: string; source?: MediaAsset["source"]; durationSeconds?: number; onProgress?: (fraction: number) => void }

/**
 * Add a file to My Media. Order: check the file, register a pending row (the database applies the quota and rate limits), upload the
 * object, then have the server verify the real bytes. If anything after registration fails, the pending row and object are removed.
 */
export async function uploadAsset(d: LibraryDeps, file: Blob & { name?: string }, opts: UploadOpts = {}): Promise<MediaAsset> {
  const fileName = (file as File).name ?? "recording";
  const { mime, kind } = await precheck(file, fileName);
  const owner = await currentUserId(d.db);
  const id = crypto.randomUUID();
  const path = libraryPath(owner, id, mime);
  const ins = await d.db.from("media_assets").insert({ id, owner_id: owner, kind, source: opts.source ?? "upload", name: (opts.name ?? displayName(fileName)).slice(0, 120), mime, bytes: file.size, storage_path: path, ...(opts.durationSeconds ? { duration_seconds: Math.min(1800, Math.round(opts.durationSeconds * 100) / 100) } : {}) });
  if (ins.error) throw mapMediaError(ins.error);
  try {
    await putObject(d, path, file, mime, opts.onProgress);
    await verifyOnServer(id);
  } catch (e) {
    await deleteAsset(d.db, id).catch(() => {});
    throw e;
  }
  const { data, error } = await d.db.from("media_assets").select(COLS).eq("id", id).single();
  if (error) throw mapMediaError(error);
  return fromRow(data as Row);
}

/** Replace the file behind an existing item (same id, so gifts that use it keep working). Refused by the database while it is live in a published gift. */
export async function replaceAssetFile(d: LibraryDeps, asset: MediaAsset, file: Blob & { name?: string }, onProgress?: (f: number) => void): Promise<MediaAsset> {
  const { mime, kind } = await precheck(file, (file as File).name ?? "replacement");
  if (kind !== asset.kind) throw new CloudError("invalid", "A replacement must be the same kind of media (image, video or audio).");
  const owner = await currentUserId(d.db);
  const path = libraryPath(owner, asset.id, mime, true);
  const { error } = await d.db.rpc("replace_media_asset", { p_asset: asset.id, p_path: path, p_mime: mime, p_bytes: file.size, p_duration: null });
  if (error) throw mapMediaError(error);
  await putObject(d, path, file, mime, onProgress);
  await verifyOnServer(asset.id);
  const { data, error: e2 } = await d.db.from("media_assets").select(COLS).eq("id", asset.id).single();
  if (e2) throw mapMediaError(e2);
  return fromRow(data as Row);
}

/** Media attached to a gift is resolved for display by asset id. Returns signed URLs by asset id for READY assets the caller owns. */
export async function resolveAssets(db: SupabaseClient, ids: string[]): Promise<Record<string, { url: string; kind: MediaKind; mime: string; name: string; durationSeconds: number | null }>> {
  const uniq = [...new Set(ids)].filter(Boolean);
  if (!uniq.length) return {};
  const { data, error } = await db.from("media_assets").select(COLS).in("id", uniq).eq("status", "ready");
  if (error) throw mapMediaError(error);
  const rows = ((data ?? []) as Row[]).map(fromRow);
  const urls = await signedLibraryUrls(db, rows.map((r) => r.path), 3600);
  const out: Record<string, { url: string; kind: MediaKind; mime: string; name: string; durationSeconds: number | null }> = {};
  for (const r of rows) if (urls[r.path]) out[r.id] = { url: urls[r.path]!, kind: r.kind, mime: r.mime, name: r.name, durationSeconds: r.durationSeconds };
  return out;
}

/** In-use information for the library UI: which of the customer's own gifts use each asset, and whether any of them is published right now. */
export async function assetUsage(db: SupabaseClient): Promise<Record<string, { gifts: { id: string; name: string }[]; published: boolean }>> {
  const { data, error } = await db.from("gift_assets").select("asset_id, gifts(id, name, status)");
  if (error) throw mapMediaError(error);
  type G = { id: string; name: string; status: string };
  const out: Record<string, { gifts: { id: string; name: string }[]; published: boolean }> = {};
  for (const r of (data ?? []) as unknown as { asset_id: string; gifts: G | G[] | null }[]) {
    const g = Array.isArray(r.gifts) ? r.gifts[0] : r.gifts;
    const e = (out[r.asset_id] ??= { gifts: [], published: false });
    e.gifts.push({ id: g?.id ?? "", name: g?.name ?? "A gift" });
    if (g?.status === "published") e.published = true;
  }
  return out;
}
