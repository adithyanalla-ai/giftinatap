/** Media kinds, formats and limits. Pure and isomorphic: used by the browser, the server routes and the tests. The database repeats these as constraints. */
/** What a customer may add (V6.0.1): photographs and short videos only. Audio and voice recordings are not accepted. */
export type UploadKind = "image" | "video";
/** "audio" survives only as a legacy value on rows uploaded before V6.0.1. It is never accepted for upload, attachment, publishing or playback. */
export type MediaKind = UploadKind | "audio";

export const MIB = 1024 * 1024;
export const KIND_LIMITS: Record<UploadKind, { maxBytes: number; mimes: readonly string[]; label: string; accept: string }> = {
  image: { maxBytes: 5 * MIB, mimes: ["image/jpeg", "image/png", "image/webp"], label: "JPEG, PNG or WebP up to 5 MB", accept: "image/jpeg,image/png,image/webp" },
  video: { maxBytes: 25 * MIB, mimes: ["video/mp4", "video/webm"], label: "MP4 or WebM up to 25 MB", accept: "video/mp4,video/webm" },
};
export const ALL_ACCEPT = Object.values(KIND_LIMITS).map((k) => k.accept).join(",");

export const EXT: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "video/mp4": "mp4", "video/webm": "webm",
};

export function kindOfMime(mime: string): UploadKind | null {
  for (const k of Object.keys(KIND_LIMITS) as UploadKind[]) if (KIND_LIMITS[k].mimes.includes(mime)) return k;
  return null;
}

/** Browsers report an empty or odd type for some files; map the file name only to a CANDIDATE, which content sniffing then confirms or rejects. */
export function candidateMime(name: string, declared: string): string {
  const base = declared.split(";")[0]!.trim().toLowerCase();
  if (kindOfMime(base)) return base;
  const ext = /\.([a-z0-9]{2,4})$/i.exec(name)?.[1]?.toLowerCase();
  return ({ mp4: "video/mp4", webm: "video/webm", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" } as Record<string, string>)[ext ?? ""] ?? base;
}

export const formatBytes = (n: number) => (n >= MIB ? `${(n / MIB).toFixed(n >= 10 * MIB ? 0 : 1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`);
export const formatDuration = (s?: number | null) => (s == null || !Number.isFinite(s) ? "" : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`);

/** A readable display name from a file name: no path, no extension, bounded. Never used as a storage path. */
export const displayName = (file: string) => (file.replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, "").replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 120) || "Untitled");

export type Validation = { ok: true; mime: string; kind: UploadKind } | { ok: false; code: "empty" | "too_large" | "type" | "content"; message: string };
const MSG = {
  empty: "That file is empty.",
  type: "That file type isn't supported. Use JPEG, PNG or WebP images, or MP4 or WebM video. Audio and voice recordings aren't supported.",
  content: "The contents of that file don't match its type, so it can't be used.",
};
export const tooLargeMessage = (kind: UploadKind) => `That ${kind} is larger than ${KIND_LIMITS[kind].maxBytes / MIB} MB. Please choose a smaller one.`;
export { MSG as MEDIA_MESSAGES };
