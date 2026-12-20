/**
 * Signature Gift Packs: curated sets of exactly three independent experiences sold for one price.
 * A pack is NOT one giant template. Each included experience is personalised and published separately.
 * Combined value and savings are always computed from the individual price table; nothing is duplicated here.
 */
import type { OccasionId, TemplateId } from "@/lib/templates/types";
import { TEMPLATE_PRICE_PAISE } from "./prices";

export type PackAvailability = "available" | "disabled";
export type PackComposition = "hero-left" | "hero-centre";

export interface PackMeta {
  id: string;
  slug: string;
  name: string;
  description: string;
  templateIds: readonly [TemplateId, TemplateId, TemplateId];
  pricePaise: number;
  composition: PackComposition;
  occasions: OccasionId[];
  availability: PackAvailability;
  /** Respectful-tone note shown on pages where sincerity matters. */
  note?: string;
}

export const PACKS: PackMeta[] = [
  {
    id: "birthday-love-pack", slug: "birthday-love-pack", name: "The Birthday Love Pack",
    description: "Celebrate their special day, tell them how much they mean to you and preserve your favourite memories together.",
    templateIds: ["little-birthday-surprise", "my-favourite-human", "little-memories"], pricePaise: 39900, composition: "hero-centre",
    occasions: ["birthday", "love", "memories"], availability: "available",
  },
  {
    id: "forever-us-pack", slug: "forever-us-pack", name: "The Forever Us Pack",
    description: "Three magical experiences for proposals, anniversaries and unforgettable romantic moments.",
    templateIds: ["will-you-be-mine", "under-the-stars", "my-favourite-human"], pricePaise: 42900, composition: "hero-centre",
    occasions: ["proposal", "love", "anniversary"], availability: "available",
  },
  {
    id: "bestie-diaries-pack", slug: "bestie-diaries-pack", name: "The Bestie Diaries Pack",
    description: "A collection of inside jokes, shared adventures, appreciation and unforgettable friendship memories.",
    templateIds: ["partners-in-crime", "little-memories", "reasons-youre-special"], pricePaise: 37900, composition: "hero-left",
    occasions: ["friendship", "memories"], availability: "available",
  },
  {
    id: "ultimate-celebration-pack", slug: "ultimate-celebration-pack", name: "The Ultimate Celebration Pack",
    description: "Three different surprises designed to make one extraordinary celebration even more memorable.",
    templateIds: ["birthday-wonderland", "secret-celebration", "little-birthday-surprise"], pricePaise: 37900, composition: "hero-left",
    occasions: ["birthday"], availability: "available",
  },
  {
    id: "from-my-heart-pack", slug: "from-my-heart-pack", name: "The From My Heart Pack",
    description: "A thoughtful collection for expressing sincerity, appreciation and the feelings that are sometimes difficult to put into words.",
    templateIds: ["sorry-my-favourite-person", "reasons-youre-special", "my-favourite-human"], pricePaise: 37900, composition: "hero-centre",
    occasions: ["apology", "love", "friendship"], availability: "available",
    note: "Sending a gift never obliges anyone to forgive, reply or respond. Each experience is gentle and pressure-free.",
  },
  {
    id: "wedding-story-pack", slug: "wedding-story-pack", name: "The Wedding Story Pack",
    description: "A cinematic wedding invitation, a beautiful memory scrapbook and a romantic experience for celebrating your journey together.",
    templateIds: ["sacred-beginnings", "little-memories", "under-the-stars"], pricePaise: 59900, composition: "hero-left",
    occasions: ["wedding", "memories", "love"], availability: "available",
  },
];

export const getPack = (idOrSlug: string): PackMeta | undefined => PACKS.find((p) => p.id === idOrSlug || p.slug === idOrSlug);
export const availablePacks = (): PackMeta[] => PACKS.filter((p) => p.availability === "available");

/** Sum of the included experiences' individual prices (paise). */
export const packValuePaise = (p: PackMeta): number => p.templateIds.reduce((s, id) => s + TEMPLATE_PRICE_PAISE[id], 0);
export const packSavingsPaise = (p: PackMeta): number => Math.max(0, packValuePaise(p) - p.pricePaise);
/** Whole percent, rounded to nearest (half up). Shown only alongside the rupee saving, never alone. */
export const packSavingsPercent = (p: PackMeta): number => { const v = packValuePaise(p); return v ? Math.round((packSavingsPaise(p) * 100) / v) : 0; };
