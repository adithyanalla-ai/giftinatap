/**
 * Asset registry. Every supplied artwork file is mapped here with its real
 * pixel dimensions (inspected from the original PNGs) so components can
 * reserve space and avoid layout shift.
 *
 * Source PNGs are retained in /assets-source. Web copies live in
 * /public/assets as WebP (full size plus -320 / -640 / -960 variants).
 */
export interface AssetDef {
  src: string;
  width: number;
  height: number;
  alt: string;
  transparent: boolean;
}

const sq = (name: string, alt: string): AssetDef => ({
  src: `/assets/${name}.webp`,
  width: 1254,
  height: 1254,
  alt,
  transparent: true,
});
const world = (name: string, alt: string): AssetDef => ({
  src: `/assets/${name}.webp`,
  width: 1448,
  height: 1086,
  alt,
  transparent: false,
});

export const ASSETS = {
  giftBoxClosed: sq("gift-box-closed", "A lavender gift box tied with a peach satin ribbon"),
  giftBoxOpen: sq("gift-box-open", "An opened gift box releasing letters, photographs and flowers"),
  bunny: sq("bunny-mascot", "The Tap For Surprise bunny mascot wearing a lavender bow"),
  ribbon: sq("signature-ribbon", "A floating peach satin ribbon"),
  occasionBirthday: sq("occasion-birthday", "A pastel birthday cake with lit candles"),
  occasionWedding: sq("occasion-wedding", "Two gold wedding rings on a satin cushion"),
  occasionLove: sq("occasion-love", "A pink envelope sealed with a heart-shaped wax seal"),
  occasionAnniversary: sq("occasion-anniversary", "An open golden heart locket with lavender ribbon"),
  occasionFriendship: sq("occasion-friendship", "Two plush bunnies cuddling together"),
  occasionFestival: sq("occasion-festival", "A brass diya lamp with flowers"),
  worldBirthday: world("world-birthday", "A floating pastel birthday celebration with cake, gifts and balloons"),
  worldWedding: world("world-wedding", "A golden Indian wedding pavilion at sunset with flowers and lanterns"),
  worldRomantic: world("world-romantic", "A moonlit lavender hillside with floating lanterns"),
  worldMemory: world("world-memory", "An open scrapbook with instant photo frames and a pink envelope"),
  envelope: {
    src: "/assets/envelope.webp",
    width: 1374,
    height: 1145,
    alt: "A cream envelope sealed with a plum wax stamp",
    transparent: true,
  } as AssetDef,
  balloons: sq("balloon-collection", "A collection of pastel balloons"),
  celebration: sq("celebration-elements", "Decorative celebration elements"),
  paper: {
    src: "/assets/paper-texture.webp",
    width: 1254,
    height: 1254,
    alt: "",
    transparent: false,
  } as AssetDef,
  giftBoxBase: sq("gift-box-base", "The base of a lavender gift box"),
  giftBoxLid: sq("gift-box-lid", "A gift box lid with a peach satin bow"),
  envelopeFlap: {
    src: "/assets/envelope-flap.webp",
    width: 1374,
    height: 1145,
    alt: "",
    transparent: true,
  } as AssetDef,
  occasionProposal: { src: "/assets/v3/proposal-4.webp", width: 390, height: 367, alt: "The bear kneels with a ring box in front of the panda", transparent: true } as AssetDef,
  occasionApology: { src: "/assets/v3/wait-1.webp", width: 322, height: 494, alt: "The bear holds a pink heart, hoping", transparent: true } as AssetDef,
  occasionMemories: { src: "/assets/v3/selfie-6.webp", width: 386, height: 394, alt: "The bear and panda take a selfie", transparent: true } as AssetDef,
  lantern: sq("floating-lantern", "A softly glowing paper lantern"),
} as const;

export type AssetKey = keyof typeof ASSETS;

/** Individual sprites extracted from the balloon / celebration sheets. */
export const BALLOON_SPRITES = [
  "pink",
  "lavender",
  "peach",
  "ivory",
  "pink-heart",
  "lavender-heart",
  "gold-star",
  "confetti",
].map((n) => `/assets/sprites/balloon-${n}.webp`);

export const sprite = (name: string) => `/assets/sprites/el-${name}.webp`;

/** Width variants generated at build time, for srcSet usage with plain <img>. */
export function srcSet(src: string, widths: number[] = [320, 640, 960]): string {
  const base = src.replace(/\.webp$/, "");
  return widths.map((w) => `${base}-${w}.webp ${w}w`).join(", ");
}
