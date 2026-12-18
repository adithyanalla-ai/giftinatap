/**
 * Optional mascot animation elements (future).
 * No mascot artwork ships in this iteration and nothing renders while the list is empty.
 * When original licensed assets exist (transparent animated WebP, GIF or WebM), register them here
 * and place `<Mascot moment="proposal" />` where wanted. Unlicensed third-party characters must not be added.
 */
export type MascotMoment = "proposal" | "romantic-message" | "friendship-surprise" | "celebration" | "photo-memory";

export interface MascotElement {
  id: string;
  moment: MascotMoment;
  /** Path under /public. Prefer transparent animated WebP or WebM; GIF only if unavoidable. */
  src: string;
  kind: "webp" | "webm" | "gif";
  width: number;
  height: number;
  alt: string;
  /** Plays once when it enters view; replaced by the first frame for reduced motion. */
  playOnce?: boolean;
}

export const MASCOTS: MascotElement[] = [];

export const mascotFor = (moment: MascotMoment) => MASCOTS.find((m) => m.moment === moment);
