import { KIND_LIMITS, MEDIA_MESSAGES, kindOfMime, tooLargeMessage, type MediaKind, type Validation } from "./limits";

/**
 * Content sniffing: identifies a file by its first bytes (magic numbers), independent of its name or declared type. This is the check that
 * stops, say, an HTML or executable file renamed to .jpg from entering the library. It identifies container families only; it is not a
 * malware scanner, and the application never executes or renders uploaded bytes as markup (media is served from private, signed URLs
 * with a fixed content type).
 */
const ascii = (b: Uint8Array, from: number, len: number) => String.fromCharCode(...b.slice(from, from + len));
export type Sniffed = { family: "jpeg" | "png" | "webp" | "mp4" | "m4a" | "webm" | "mp3" | "wav" | "ogg" } | null;

export function sniff(b: Uint8Array): Sniffed {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { family: "jpeg" };
  if (b[0] === 0x89 && ascii(b, 1, 3) === "PNG" && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return { family: "png" };
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return { family: "webp" };
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WAVE") return { family: "wav" };
  if (ascii(b, 4, 4) === "ftyp") { const brand = ascii(b, 8, 4); return { family: brand === "M4A " || brand === "M4B " ? "m4a" : "mp4" }; }
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { family: "webm" };
  if (ascii(b, 0, 4) === "OggS") return { family: "ogg" };
  if (ascii(b, 0, 3) === "ID3" || (b[0] === 0xff && (b[1]! & 0xe0) === 0xe0 && (b[1]! & 0x06) !== 0)) return { family: "mp3" };
  return null;
}

/** Families each declared MIME type may legitimately contain. (An .m4a is often labelled audio/mp4; a recording may be a webm audio-only file.) */
const ALLOWED: Record<string, readonly string[]> = {
  "image/jpeg": ["jpeg"], "image/png": ["png"], "image/webp": ["webp"],
  "video/mp4": ["mp4", "m4a"], "video/webm": ["webm"],
  "audio/mpeg": ["mp3"], "audio/mp4": ["m4a", "mp4"], "audio/x-m4a": ["m4a", "mp4"],
  "audio/wav": ["wav"], "audio/x-wav": ["wav"], "audio/wave": ["wav"], "audio/webm": ["webm"], "audio/ogg": ["ogg"],
};

/** The single validation used in the browser (before upload) and on the server (after upload, on the real object). */
export function validateMediaFile(opts: { declaredMime: string; bytes: number; head: Uint8Array }): Validation {
  const kind = kindOfMime(opts.declaredMime);
  if (!kind) return { ok: false, code: "type", message: MEDIA_MESSAGES.type };
  if (opts.bytes <= 0) return { ok: false, code: "empty", message: MEDIA_MESSAGES.empty };
  if (opts.bytes > KIND_LIMITS[kind].maxBytes) return { ok: false, code: "too_large", message: tooLargeMessage(kind) };
  const s = sniff(opts.head);
  if (!s || !ALLOWED[opts.declaredMime]?.includes(s.family)) return { ok: false, code: "content", message: MEDIA_MESSAGES.content };
  return { ok: true, mime: opts.declaredMime, kind };
}
export type { MediaKind };
