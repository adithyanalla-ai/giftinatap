"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { GiftContent, PhotoSlot } from "@/lib/templates/types";

/** Only photos that actually have an image are rendered. Empty optional galleries therefore disappear. */
export const usePhotos = (c: GiftContent): PhotoSlot[] => (c.extras.hidePhotos === "1" ? [] : c.photos.filter((p) => !!p.src));
export const photoById = (c: GiftContent, id: string) => c.photos.find((p) => p.id === id && p.src);
export const isSample = (p: PhotoSlot) => !!p.sampleSrc && p.src === p.sampleSrc;
const pos = (p?: PhotoSlot) => (p?.focus ? `${p.focus.x}% ${p.focus.y}%` : "50% 40%");

/**
 * Fills its (relatively positioned) parent. Bundled artwork goes through next/image (responsive WebP);
 * customer blob/data URLs are shown directly because they cannot be optimised server-side.
 */
export function SmartImg({ src, alt, sizes = "(min-width:1024px) 50vw, 100vw", priority = false, slot, className = "", fit }: { src: string; alt: string; sizes?: string; priority?: boolean; slot?: PhotoSlot; className?: string; fit?: "cover" | "contain" }) {
  const f = fit ?? slot?.fit ?? "cover";
  const z = slot?.zoom && slot.zoom > 1 ? Math.min(3, slot.zoom) : 1;
  const style = { objectPosition: pos(slot), ...(z > 1 ? { transform: `scale(${z})`, transformOrigin: pos(slot) } : {}) } as const;
  const cls = `${f === "cover" ? "object-cover" : "object-contain"} ${className}`;
  if (src.startsWith("/assets/")) return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className={cls} style={style} draggable={false} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className={`absolute inset-0 h-full w-full ${cls}`} style={style} draggable={false} decoding="async" loading={priority ? "eager" : "lazy"} />;
}

export function SampleTag({ className = "" }: { className?: string }) {
  return <span className={`absolute rounded bg-midnight/70 px-1.5 py-0.5 text-[0.55rem] font-medium uppercase tracking-[0.12em] text-ivory ${className}`}>Sample art</span>;
}

/** Accessible full-screen photo viewer (native dialog: focus trap, Esc, focus return). */
export function Lightbox({ photos, index, onClose, onIndex }: { photos: PhotoSlot[]; index: number | null; onClose: () => void; onIndex: (i: number) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (index !== null && !d.open) d.showModal();
    if (index === null && d.open) d.close();
  }, [index]);
  const n = photos.length;
  const cur = index === null ? null : photos[index];
  const go = (d: number) => onIndex((((index ?? 0) + d) % n + n) % n);
  const start = useRef<number | null>(null);
  return (
    <dialog
      ref={ref}
      aria-label="Photo viewer"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      onKeyDown={(e) => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); }}
      className="m-0 h-[100dvh] max-h-none w-screen max-w-none bg-transparent p-0 backdrop:bg-black/90"
    >
      {cur && (
        <div className="relative flex h-full flex-col text-ivory" onPointerDown={(e) => { start.current = e.clientX; }} onPointerUp={(e) => { if (start.current !== null && Math.abs(e.clientX - start.current) > 60) go(e.clientX < start.current ? 1 : -1); start.current = null; }}>
          <div className="flex items-center justify-between px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <p className="text-sm text-ivory/70" aria-live="polite">{(index ?? 0) + 1} of {n}</p>
            <button type="button" onClick={onClose} autoFocus className="min-h-11 rounded-full bg-ivory px-5 text-sm font-medium text-midnight">Close</button>
          </div>
          <div className="relative min-h-0 flex-1">
            <SmartImg src={cur.src!} alt={cur.caption || "Photograph"} sizes="100vw" fit="contain" slot={{ ...cur, focus: undefined }} />
          </div>
          <div className="flex items-center justify-between gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
            <button type="button" onClick={() => go(-1)} className="min-h-11 rounded-full border border-ivory/40 px-5 text-sm">Previous</button>
            <p className="min-w-0 flex-1 text-center font-heading text-lg italic">{cur.caption}</p>
            <button type="button" onClick={() => go(1)} className="min-h-11 rounded-full border border-ivory/40 px-5 text-sm">Next</button>
          </div>
        </div>
      )}
    </dialog>
  );
}

/** Small hook for lightbox state. */
export function useLightbox() {
  const [i, setI] = useState<number | null>(null);
  return { index: i, open: (k: number) => setI(k), close: () => setI(null), set: setI };
}
