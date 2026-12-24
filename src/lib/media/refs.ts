import type { GiftContent } from "@/lib/templates/types";

export interface AssetRefs { videoAudio: string[]; photos: string[]; posters: string[]; all: string[] }
/** Every library asset a content document points at (the database trigger uses the same rule: media[].assetId/posterAssetId and photos[].assetId). */
export function contentAssetRefs(c: GiftContent): AssetRefs {
  const videoAudio = (c.media ?? []).map((m) => m.assetId);
  const posters = (c.media ?? []).flatMap((m) => (m.posterAssetId ? [m.posterAssetId] : []));
  const photos = c.photos.flatMap((p) => (p.assetId ? [p.assetId] : []));
  return { videoAudio, photos, posters, all: [...new Set([...videoAudio, ...photos, ...posters])] };
}
