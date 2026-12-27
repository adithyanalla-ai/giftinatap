export type OccasionId =
  | "birthday"
  | "wedding"
  | "love"
  | "anniversary"
  | "friendship"
  | "festival"
  | "proposal"
  | "apology"
  | "memories";

export type TemplateId =
  | "birthday-wonderland"
  | "royal-vows"
  | "sacred-beginnings"
  | "secret-celebration"
  | "under-the-stars"
  | "little-memories"
  | "will-you-be-mine"
  | "my-favourite-human"
  | "partners-in-crime"
  | "sorry-my-favourite-person"
  | "reasons-youre-special"
  | "little-birthday-surprise";

export type AccentId = "plum" | "lavender" | "peach" | "gold" | "rose";

/** One photo slot in a template. `src` is a resolved URL (asset path or blob URL). */
export interface PhotoSlot {
  id: string;
  src?: string;
  caption: string;
  /** Demonstration artwork shown ONLY in sample mode. Never persisted or published. */
  sampleSrc?: string;
  /** How the photo sits in its frame. Customer-adjustable. */
  fit?: "cover" | "contain";
  /** Focal point (0-100) used as object-position so faces stay visible when cropped. */
  focus?: { x: number; y: number };
  /** Non-destructive crop: magnification (1 to 3) around the focal point. The uploaded original is never modified. */
  zoom?: number;
  /** The customer removed the sample art from this slot, so it stays empty (and hidden) until they add a photo. */
  noSample?: boolean;
  /** Cloud only: object path inside the private `gift-media` bucket (`<owner>/<gift>/<slot>-<token>.<ext>`). Never a URL. */
  path?: string;
  /** Cloud only: a My Media library image used in this slot instead of a photo stored inside the gift. Never a URL. */
  assetId?: string;
}

/**
 * The single content model rendered by every template, whether it holds
 * sample content, customer-entered content, or (later) published content.
 */
export interface GiftContent {
  recipientName: string;
  senderName: string;
  occasion: string;
  eventDate: string; // yyyy-mm-dd
  eventTime: string; // HH:mm
  location: string;
  message: string;
  accent: AccentId;
  musicUrl: string;
  /** Template specific text fields (partner names, schedule lines, notes…). */
  extras: Record<string, string>;
  photos: PhotoSlot[];
  /** Optional personal videos and voice messages from My Media, attached to named moments of the gift. */
  media?: import("@/lib/media/chapters").MediaAttachment[];
}

export type FieldKind = "text" | "textarea" | "date" | "time" | "url" | "select";

export interface FieldDef {
  /** Top level GiftContent key, or `extras.someKey`. */
  key: string;
  label: string;
  kind: FieldKind;
  placeholder?: string;
  help?: string;
  max?: number;
  required?: boolean;
  options?: { value: string; label: string }[];
}

export interface TemplateMeta {
  id: TemplateId;
  slug: string;
  name: string;
  occasion: OccasionId;
  occasionLabel: string;
  /** Occasion filters this template appears under. */
  occasions: OccasionId[];
  blurb: string;
  /** Short, truthful list of the interactive moments inside this template. */
  features: string[];
  /** Number of real screenshots in /public/previews/<slug>-N.webp. */
  previewShots: number;
  keywords: string[];
  /** Cinematic 4:3 product thumbnail (central registry in lib/catalog/thumbnails). */
  thumbnail: import("@/lib/catalog/thumbnails").Thumbnail;
  cover: string; // asset path used as an honest template cover
  coverAlt: string;
  coverFit: "cover" | "contain";
  coverBg: string;
  /** Number of editable photo slots. */
  photoSlots: number;
  supportsAccent: boolean;
  supportsMusic: boolean;
  fields: FieldDef[];
  sample: GiftContent;
}
