/** Central thumbnail registry: one 4:3 cinematic thumbnail per individual gift. Sources live in assets-source/thumbnails. */
import type { TemplateId } from "@/lib/templates/types";

export interface Thumbnail { src: string; srcSet: string; width: number; height: number; alt: string }

const ALT: Record<TemplateId, string> = {
  "birthday-wonderland": "A pastel birthday scene with an open gift, tiered cake, balloons and flowers",
  "royal-vows": "A cream wedding envelope with a plum wax seal, framed couple portrait and wedding rings on satin",
  "sacred-beginnings": "Carved ivory palace doors opening onto a decorated wedding mandap",
  "secret-celebration": "A plum gift box with gold ribbon, a bunny and floating balloons",
  "under-the-stars": "A moonlit lavender path with floating lanterns and a sealed love letter",
  "little-memories": "An open scrapbook of couple photographs with pressed flowers and a sealed envelope",
  "will-you-be-mine": "A bear and a panda with a bouquet in a flowering garden arch",
  "my-favourite-human": "A bear and a panda cuddled on plum velvet with a photo album and a letter",
  "partners-in-crime": "A bear and a panda on a picnic blanket with a camera, cookies and instant photos",
  "sorry-my-favourite-person": "A gentle bear holding a heart on a lavender cushion beside flowers and a letter",
  "reasons-youre-special": "A gift box bursting with hearts, photographs and little notes",
  "little-birthday-surprise": "A bear and a panda with a birthday cake, presents and balloons",
};

export function thumbnailFor(id: TemplateId): Thumbnail {
  const b = `/api/preview-image/${id}`; // watermarked rendition served from private storage (V6.0.2)
  return { src: `${b}-800.webp`, srcSet: `${b}-480.webp 480w, ${b}-800.webp 800w, ${b}-1200.webp 1200w`, width: 1200, height: 900, alt: ALT[id] };
}
