import type { GiftContent } from "@/lib/templates/types";

/**
 * V6.0.1 media policy: NO music, NO audio attachments, NO sound from customer video.
 *
 * These are code constants on purpose, not environment switches or database settings: nothing (an env var, a flag flipped when payments
 * go live, an old draft, a direct API call) can turn music back on. Introducing music again needs a separate, explicitly approved release
 * with documented rights; see docs/v6.0.1-music-removal.md.
 *
 * Old data is handled by ignoring it: drafts and published snapshots saved before V6.0.1 may still carry a `musicUrl` or an audio
 * attachment. `sanitizeGiftContent` removes them wherever content is read or written, so they can never reach a player.
 */
export const MUSIC_ENABLED = false as const;
export const AUDIO_ATTACHMENTS_ENABLED = false as const;
/** Customer videos are played muted because a clip's soundtrack cannot be checked for music rights. */
export const VIDEO_SOUND_ENABLED = false as const;

export const AUDIO_REMOVED_MESSAGE = "Audio files and voice recordings aren't available. Photographs and short videos are.";
export const MUSIC_REMOVED_MESSAGE = "Background music isn't available.";

type Loose = Omit<GiftContent, "media"> & { musicUrl?: unknown; media?: Array<{ kind?: string }> & GiftContent["media"] };

/** Returns content with the deprecated music field removed and audio attachments dropped. Pure; never mutates its input. */
export function sanitizeGiftContent<T extends object>(content: T): T {
  const c = { ...(content as unknown as Loose) } as Record<string, unknown> & Loose;
  delete c.musicUrl;
  if (Array.isArray(c.media)) {
    const kept = c.media.filter((m) => m && m.kind === "video");
    if (kept.length) c.media = kept as GiftContent["media"]; else delete (c as { media?: unknown }).media;
  }
  return c as unknown as T;
}

/** True when the content carries anything V6.0.1 removes (used to decide whether a stored draft needs rewriting). */
export function hasRemovedAudio(content: unknown): boolean {
  const c = content as { musicUrl?: unknown; media?: Array<{ kind?: string }> } | null;
  if (!c || typeof c !== "object") return false;
  if (typeof c.musicUrl === "string" && c.musicUrl !== "") return true;
  if ("musicUrl" in c) return true;
  return Array.isArray(c.media) && c.media.some((m) => m?.kind !== "video");
}
