import type { TemplateId } from "@/lib/templates/types";
import type { UploadKind } from "./limits";

/**
 * Where personal media may go. Each template offers a few labelled "moments" (chapters) and says which media kinds each accepts, so an
 * unsupported kind can never be attached to an incompatible field. Video is always optional. V6.0.1: video only; audio and voice moments were removed.
 */
export interface MediaChapter { id: string; label: string; kinds: readonly UploadKind[]; hint: string }
export const MAX_MEDIA_PER_GIFT = 6;
export const MAX_MEDIA_PER_CHAPTER = 2;

const wish: MediaChapter = { id: "wish", label: "A personal message", kinds: ["video"], hint: "A short video that plays inside the gift (without sound)." };
export const TEMPLATE_CHAPTERS: Record<TemplateId, readonly MediaChapter[]> = {
  "birthday-wonderland": [{ id: "wish", label: "Birthday video wish", kinds: ["video"], hint: "Your own birthday wish, played in the celebration." }],
  "little-birthday-surprise": [{ id: "wish", label: "Surprise video wish", kinds: ["video"], hint: "A short clip to open with the surprise." }],
  "secret-celebration": [wish],
  "under-the-stars": [],
  "little-memories": [{ id: "memory", label: "Memory recording", kinds: ["video"], hint: "A recording that goes with these memories." }],
  "will-you-be-mine": [],
  "my-favourite-human": [{ id: "note", label: "Personal recording", kinds: ["video"], hint: "A short video for them." }],
  "partners-in-crime": [{ id: "memory", label: "Friendship video memory", kinds: ["video"], hint: "A clip from your adventures." }],
  "sorry-my-favourite-person": [],
  "reasons-youre-special": [],
  "royal-vows": [{ id: "film", label: "Wedding film", kinds: ["video"], hint: "A short film or highlight clip." }],
  "sacred-beginnings": [{ id: "film", label: "Wedding film", kinds: ["video"], hint: "A short film or highlight clip." }],
};
export const chaptersFor = (t: TemplateId) => TEMPLATE_CHAPTERS[t] ?? [];

export interface MediaAttachment {
  id: string;
  assetId: string;
  /** Legacy: old attachments may say "audio". They are dropped on read and can never be created or played. */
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
export function canAttach(t: TemplateId, existing: readonly MediaAttachment[], next: { chapter: string; kind: UploadKind | "audio"; assetId: string }): AttachProblem | null {
  const ch = chaptersFor(t).find((c) => c.id === next.chapter);
  if (!ch) return "chapter";
  if (next.kind === "image" || !ch.kinds.includes(next.kind as UploadKind)) return "kind";
  if (existing.length >= MAX_MEDIA_PER_GIFT) return "gift_full";
  if (existing.filter((m) => m.chapter === next.chapter).length >= MAX_MEDIA_PER_CHAPTER) return "chapter_full";
  if (existing.some((m) => m.chapter === next.chapter && m.assetId === next.assetId)) return "duplicate";
  return null;
}
export const ATTACH_MESSAGES: Record<AttachProblem, string> = {
  kind: "This part of the gift can't hold that kind of media.",
  chapter: "That part isn't available in this gift.",
  chapter_full: `This part can hold up to ${MAX_MEDIA_PER_CHAPTER} items.`,
  gift_full: `A gift can include up to ${MAX_MEDIA_PER_GIFT} videos.`,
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
