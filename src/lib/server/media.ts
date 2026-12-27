import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { validateMediaFile } from "@/lib/media/sniff";

export const LIBRARY_BUCKET = "media-library";
export interface AssetRow { id: string; owner_id: string; kind: string; mime: string; bytes: number; storage_path: string; status: string }

export type VerifyOutcome =
  | { ok: true; already?: boolean }
  | { ok: false; code: "not_found" | "missing_object" | "size_mismatch" | "invalid" | "unavailable"; message: string };

/** What the server needs to look at an object: its stored size and its first bytes. Injected so the logic is testable without Supabase. */
export interface ObjectReader { stat(path: string): Promise<{ size: number } | null>; head(path: string, n: number): Promise<Uint8Array | null> }

/** Storage-backed reader: size from the object listing, first bytes with a Range request on a short-lived signed URL (never downloads a whole video). */
export function storageReader(admin: SupabaseClient): ObjectReader {
  return {
    async stat(path) {
      const i = path.lastIndexOf("/");
      const { data, error } = await admin.storage.from(LIBRARY_BUCKET).list(path.slice(0, i), { search: path.slice(i + 1), limit: 5 });
      if (error) throw new Error("list failed");
      const hit = (data ?? []).find((o) => o.name === path.slice(i + 1));
      const size = Number((hit?.metadata as { size?: number } | undefined)?.size);
      return hit && Number.isFinite(size) ? { size } : null;
    },
    async head(path, n) {
      const s = await admin.storage.from(LIBRARY_BUCKET).createSignedUrl(path, 60);
      if (s.error || !s.data?.signedUrl) throw new Error("sign failed");
      const r = await fetch(s.data.signedUrl, { headers: { Range: `bytes=0-${n - 1}` }, cache: "no-store" });
      if (!r.ok && r.status !== 206) return null;
      return new Uint8Array((await r.arrayBuffer()).slice(0, n));
    },
  };
}

/**
 * Verifies an uploaded object against its (already limit-checked) database row: it must exist, have exactly the declared size, and its
 * first bytes must match the declared type. Only then is the row marked ready. Anything else is rejected and the object and row removed.
 */
export async function verifyUpload(row: AssetRow, reader: ObjectReader): Promise<VerifyOutcome> {
  if (row.status === "ready") return { ok: true, already: true };
  let stat; try { stat = await reader.stat(row.storage_path); } catch { return { ok: false, code: "unavailable", message: "We couldn't check the upload. Please try again." }; }
  if (!stat) return { ok: false, code: "missing_object", message: "The upload didn't arrive. Please try again." };
  if (stat.size !== Number(row.bytes)) return { ok: false, code: "size_mismatch", message: "The uploaded file doesn't match what was declared, so it was rejected." };
  let head; try { head = await reader.head(row.storage_path, 64); } catch { return { ok: false, code: "unavailable", message: "We couldn't check the upload. Please try again." }; }
  if (!head) return { ok: false, code: "unavailable", message: "We couldn't check the upload. Please try again." };
  const v = validateMediaFile({ declaredMime: row.mime, bytes: stat.size, head });
  return v.ok && v.kind === row.kind ? { ok: true } : { ok: false, code: "invalid", message: v.ok ? "The file's type doesn't match." : v.message };
}

/** Removes queued objects (tombstones) and abandoned pending uploads. Returns counts. Safe to run repeatedly. */
export async function sweepLibrary(admin: SupabaseClient, now = Date.now()): Promise<{ removedObjects: number; abandoned: number; errors: number }> {
  let removedObjects = 0, abandoned = 0, errors = 0;
  const q = await admin.from("media_deletions").select("storage_path, bucket").limit(200);
  if (q.error) return { removedObjects, abandoned, errors: 1 };
  for (const row of (q.data ?? []) as { storage_path: string; bucket: string }[]) {
    const r = await admin.storage.from(row.bucket).remove([row.storage_path]);
    if (r.error) { errors++; continue; }
    await admin.from("media_deletions").delete().eq("storage_path", row.storage_path);
    removedObjects++;
  }
  const cutoff = new Date(now - 2 * 3600_000).toISOString();
  const stale = await admin.from("media_assets").select("id, storage_path").eq("status", "pending").lt("created_at", cutoff).limit(100);
  for (const a of (stale.data ?? []) as { id: string; storage_path: string }[]) {
    const r = await admin.storage.from(LIBRARY_BUCKET).remove([a.storage_path]);
    if (r.error) { errors++; continue; }
    await admin.from("media_assets").delete().eq("id", a.id);   // the delete trigger queues the path again, which the next run clears harmlessly
    abandoned++;
  }
  return { removedObjects, abandoned, errors };
}

export interface LibraryReport { dryRun: true; queuedObjects: number; queuedButStillReferenced: number; abandonedPending: number; abandonedButReferenced: number; wouldRemove: number; note: string }
/**
 * Read-only maintenance report (V5.9). Counts what a sweep WOULD remove and flags anything still referenced by a gift, a library row or a
 * published snapshot, which a sweep must never touch. It deletes nothing.
 */
export async function reportLibrary(admin: SupabaseClient, now = Date.now()): Promise<LibraryReport> {
  const q = await admin.from("media_deletions").select("storage_path").limit(500);
  const paths = ((q.data ?? []) as { storage_path: string }[]).map((r) => r.storage_path);
  let referenced = 0;
  if (paths.length) {
    const [a, g] = await Promise.all([
      admin.from("media_assets").select("storage_path").in("storage_path", paths),
      admin.from("gift_media").select("storage_path").in("storage_path", paths),
    ]);
    const live = new Set([...(a.data ?? []), ...(g.data ?? [])].map((r: { storage_path: string }) => r.storage_path));
    referenced = paths.filter((p) => live.has(p)).length;
  }
  const cutoff = new Date(now - 2 * 3600_000).toISOString();
  const stale = await admin.from("media_assets").select("id, storage_path").eq("status", "pending").lt("created_at", cutoff).limit(500);
  const sp = ((stale.data ?? []) as { id: string; storage_path: string }[]);
  let staleRef = 0;
  if (sp.length) { const used = await admin.from("gift_media").select("storage_path").in("storage_path", sp.map((x) => x.storage_path)); staleRef = (used.data ?? []).length; }
  return { dryRun: true, queuedObjects: paths.length, queuedButStillReferenced: referenced, abandonedPending: sp.length, abandonedButReferenced: staleRef, wouldRemove: paths.length - referenced + sp.length - staleRef, note: "Report only. Nothing was deleted. Set MEDIA_CLEANUP_ENABLED=true to let this endpoint run the sweep." };
}
