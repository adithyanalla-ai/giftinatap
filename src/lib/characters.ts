/**
 * Bear (peach bow) and panda (lavender bow) character art from Assets GIAT 4.
 * Every supplied PNG is a SHEET of separate, real poses, sliced by scripts/build-v3-assets.py.
 * Nothing here is an animation file: movement comes from stepping through genuine poses plus secondary motion in CSS.
 */
export type SheetKey = "proposal" | "bouquet" | "hug" | "kiss" | "wait" | "highfive" | "snacks" | "selfie" | "gifts" | "peek";

export const SHEETS: Record<SheetKey, { frames: number; w: number; h: number; label: string }> = {
  proposal: { frames: 9, w: 390, h: 367, label: "The bear and panda: a shy proposal with a ring" },
  bouquet: { frames: 9, w: 401, h: 418, label: "The bear gives the panda a bouquet" },
  hug: { frames: 9, w: 404, h: 367, label: "The bear and panda share a hug" },
  kiss: { frames: 9, w: 404, h: 337, label: "The panda blows the bear a kiss" },
  wait: { frames: 6, w: 322, h: 494, label: "The bear waits hopefully, holding a pink heart" },
  highfive: { frames: 9, w: 407, h: 353, label: "The bear and panda high five" },
  snacks: { frames: 9, w: 414, h: 331, label: "The bear and panda share snacks" },
  selfie: { frames: 9, w: 386, h: 394, label: "The bear and panda take a selfie" },
  gifts: { frames: 9, w: 410, h: 348, label: "The bear and panda swap gifts" },
  peek: { frames: 4, w: 480, h: 593, label: "The panda peeks in and waves" },
};

export const frameSrc = (k: SheetKey, i: number) => `/assets/v3/${k}-${Math.max(0, Math.min(SHEETS[k].frames - 1, i))}.webp`;
export const DUO = {
  bear: { src: "/assets/v3/duo-bear.webp", w: 451, h: 640, alt: "The caramel bear with a peach bow" },
  panda: { src: "/assets/v3/duo-panda.webp", w: 449, h: 640, alt: "The panda with a lavender bow" },
};

/** Where animated artwork can plug in later (animated WebP / GIF / WebM) without touching templates. */
export type CharacterSource =
  | { kind: "pose"; sheet: SheetKey; poses: number[]; interval?: number }
  | { kind: "image"; src: string; w: number; h: number; alt: string }
  | { kind: "video"; src: string; poster: string; w: number; h: number; alt: string };
