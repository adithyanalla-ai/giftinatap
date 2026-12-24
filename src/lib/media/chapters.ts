import type { TemplateId } from "@/lib/templates/types";
import type { MediaKind } from "./limits";

/**
 * Where personal media may go. Each template offers a few labelled "moments" (chapters) and says which media kinds each accepts, so an
 * unsupported kind can never be attached to an incompatible field. Video and audio are always optional.
 */
export interface MediaChapter { id: string; label: string; kinds: readonly MediaKind[]; hint: string }
export const MAX_MEDIA_PER_GIFT = 6;
export const MAX_MEDIA_PER_CHAPTER = 2;

const wish: MediaChapter = { id: "wish", label: "A personal message", kinds: ["video", "audio"], hint: "A short video or voice note that plays inside the gift." };
export const TEMPLATE_CHAPTERS: Record<TemplateId, readonly MediaChapter[]> = {
  "birthday-wonderland": [{ id: "wish", label: "Birthday video wish", kinds: ["video", "audio"], hint: "Your own birthday wish, played in the celebration." }],
  "little-birthday-surprise": [{ id: "wish", label: "Surprise video wish", kinds: ["video", "audio"], hint: "A short clip to open with the surprise." }],
  "secret-celebration": [wish],
  "under-the-stars": [{ id: "whisper", label: "A whispered message", kinds: ["audio"], hint: "Your voice, under the stars." }],
  "little-memories": [{ id: "memory", label: "Memory recording", kinds: ["video", "audio"], hint: "A recording that goes with these memories." }],
  "will-you-be-mine": [{ id: "voice", label: "Romantic voice message", kinds: ["audio"], hint: "Say it in your own voice." }],
  "my-favourite-human": [{ id: "note", label: "Personal recording", kinds: ["video", "audio"], hint: "A video or voice note for them." }],
  "partners-in-crime": [{ id: "memory", label: "Friendship video memory", kinds: ["video", "audio"], hint: "A clip from your adventures." }],
  "sorry-my-favourite-person": [{ id: "voice", label: "An apology in your voice", kinds: ["audio"], hint: "Sometimes a voice says it best." }],
  "reasons-youre-special": [{ id: "letter", label: "Audio letter", kinds: ["audio"], hint: "Read your reasons aloud." }],
  "royal-vows": [{ id: "film", label: "Wedding film", kinds: ["video"], hint: "A short film or highlight clip." }, { id: "message", label: "Voice message to guests", kinds: ["audio"], hint: "A welcome in your own voice." }],
  "sacred-beginnings": [{ id: "film", label: "Wedding film", kinds: ["video"], hint: "A short film or highlight clip." }, { id: "message", label: "Voice message to guests", kinds: ["audio"], hint: "A welcome in your own voice." }],
};
export const chaptersFor = (t: TemplateId) => TEMPLATE_CHAPTERS[t] ?? [];

export interface MediaAttachment {
  id: string;
  assetId: string;
  kind: "video" | "audio";
  chapter: string;
  title: string;
  /** Optional poster image (a library image). */
  posterAssetId?: string;
  /** Resolved at display time only (signed URL). Never stored, never persisted in a draft or snapshot. */
  src?: string;
  posterSrc?: string;
  mime?: string;
  durationSeconds?: number;
}

export type AttachProblem = "kind" | "chapter" | "chapter_full" | "gift_full" | "duplicate";
/** Pure rule check used by the studio before attaching, and by the server before publishing. */
export function canAttach(t: TemplateId, existing: readonly MediaAttachment[], next: { chapter: string; kind: MediaKind; assetId: string }): AttachProblem | null {
  const ch = chaptersFor(t).find((c) => c.id === next.chapter);
  if (!ch) return "chapter";
  if (next.kind === "image" || !ch.kinds.includes(next.kind)) return "kind";
  if (existing.length >= MAX_MEDIA_PER_GIFT) return "gift_full";
  if (existing.filter((m) => m.chapter === next.chapter).length >= MAX_MEDIA_PER_CHAPTER) return "chapter_full";
  if (existing.some((m) => m.chapter === next.chapter && m.assetId === next.assetId)) return "duplicate";
  return null;
}
export const ATTACH_MESSAGES: Record<AttachProblem, string> = {
  kind: "This part of the gift can't hold that kind of media.",
  chapter: "That part isn't available in this gift.",
  chapter_full: `This part can hold up to ${MAX_MEDIA_PER_CHAPTER} items.`,
  gift_full: `A gift can include up to ${MAX_MEDIA_PER_GIFT} videos or recordings.`,
  duplicate: "That item is already in this part.",
};

/** Content-model validation: every attachment must be well-formed for this template. Returns problems; empty means valid. */
export function validateAttachments(t: TemplateId, media: readonly MediaAttachment[] | undefined): string[] {
  const out: string[] = []; const list = media ?? []; const seen: MediaAttachment[] = [];
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  for (const m of list) {
    if (!uuid.test(m.assetId) || (m.posterAssetId && !uuid.test(m.posterAssetId))) { out.push("A media reference is not valid."); continue; }
    const p = canAttach(t, seen, { chapter: m.chapter, kind: m.kind, assetId: m.assetId });
    if (p) out.push(ATTACH_MESSAGES[p]);
    seen.push(m);
  }
  return out;
}
