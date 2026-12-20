/**
 * THE single authoritative price table for individual gifts. Integer paise only.
 * Owner-approved launch pricing. Every surface (cards, previews, packs, editor, checkout, enquiries) reads from here.
 * Browser-supplied amounts are never trusted; a server must recompute from this table.
 */
import type { TemplateId } from "@/lib/templates/types";

export const MIN_GIFT_PAISE = 14900;

export const TEMPLATE_PRICE_PAISE: Record<TemplateId, number> = {
  "birthday-wonderland": 17900,
  "royal-vows": 29900,
  "sacred-beginnings": 34900,
  "secret-celebration": 14900,
  "under-the-stars": 19900,
  "little-memories": 19900,
  "will-you-be-mine": 17900,
  "my-favourite-human": 17900,
  "partners-in-crime": 14900,
  "sorry-my-favourite-person": 14900,
  "reasons-youre-special": 14900,
  "little-birthday-surprise": 14900,
};
