"use client";
import { useEffect, useMemo, useState } from "react";
import { libraryDeps } from "@/lib/cloud/client";
import { resolveAssets } from "@/lib/cloud/library";
import type { GiftContent } from "@/lib/templates/types";
import { contentAssetRefs } from "@/lib/media/refs";

type Resolved = Awaited<ReturnType<typeof resolveAssets>>;

/**
 * Library items inside a draft are stored as references (asset ids) only. This resolves them to short-lived signed URLs for the
 * signed-in owner and returns a display copy of the content for the live preview. The display copy is never saved.
 */
export function useResolvedMedia(content: GiftContent, enabled = true) {
  const [lib, setLib] = useState<Resolved>({});
  const key = useMemo(() => (enabled ? contentAssetRefs(content).all.sort().join(",") : ""), [content, enabled]);
  useEffect(() => {
    const ids = key ? key.split(",") : [];
    const d = ids.length ? libraryDeps() : null;
    if (!d) { setLib({}); return; }
    let live = true;
    resolveAssets(d.db, ids).then((r) => { if (live) setLib(r); }).catch(() => { if (live) setLib({}); });
    return () => { live = false; };
  }, [key]);
  const display = useMemo<GiftContent>(() => ({
    ...content,
    photos: content.photos.map((p) => (p.assetId && lib[p.assetId]?.kind === "image" ? { ...p, src: lib[p.assetId]!.url } : p)),
    ...(content.media ? { media: content.media.map((m) => { const a = lib[m.assetId]; const po = m.posterAssetId ? lib[m.posterAssetId] : undefined; return { ...m, ...(a ? { src: a.url, mime: a.mime, ...(a.durationSeconds ? { durationSeconds: a.durationSeconds } : {}) } : {}), ...(po ? { posterSrc: po.url } : {}) }; }) } : {}),
  }), [content, lib]);
  return { lib, display };
}
