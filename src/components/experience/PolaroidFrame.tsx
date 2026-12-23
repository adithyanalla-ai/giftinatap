"use client";

import Image from "next/image";
import { useState } from "react";
import type { PhotoSlot } from "@/lib/templates/types";

/**
 * The supplied transparent Polaroid frame (Asset 95, 900x856 after trimming) is a REAL
 * overlay: the photograph sits behind it, inside the measured window
 * (x 5.14–94.76 %, y 4.5–76.43 % of the frame). Optional hidden note on the back (tap to flip).
 */
const WIN = { l: 13.24, t: 11.06, r: 86.68, b: 82.23 }; // Asset 95 aperture, measured in the asset manifest

export function PolaroidFrame({ photo, note, rotate = 0, className = "", sizes = "(min-width:640px) 260px, 44vw", showCaption = true, onExpand }: { photo: PhotoSlot; note?: string; rotate?: number; className?: string; sizes?: string; showCaption?: boolean; onExpand?: () => void }) {
  const [flipped, setFlipped] = useState(false);
  const isSample = !!photo.sampleSrc && photo.src === photo.sampleSrc;
  const canFlip = !!note;
  const face = (
    <div className="relative w-full" style={{ aspectRatio: "900 / 856" }}>
      {/* photograph behind the frame */}
      <div className="absolute overflow-hidden bg-blush" style={{ left: `${WIN.l}%`, top: `${WIN.t}%`, width: `${WIN.r - WIN.l}%`, height: `${WIN.b - WIN.t}%` }}>
        {photo.src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo.src} alt={photo.caption || "Photograph"} className="h-full w-full object-cover" draggable={false} />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-blush to-lavender text-center text-[0.65rem] font-medium uppercase tracking-[0.14em] text-plum/85" role="img" aria-label="Photo placeholder">
            Your photo here
          </div>
        )}
      </div>
      <Image src="/assets/v5/polaroid.webp" alt="" width={900} height={856} sizes={sizes} className="pointer-events-none absolute inset-0 h-full w-full drop-shadow-[0_14px_14px_rgba(36,29,53,0.25)]" draggable={false} />
      {showCaption && (
        <p className="hand absolute inset-x-[8%] text-center text-[clamp(0.95rem,2.2cqw,1.2rem)] leading-tight text-plum" style={{ top: "86%", height: "11%", display: "flex", alignItems: "center", justifyContent: "center" }}>
          {photo.caption}
        </p>
      )}
      {isSample && <span className="absolute right-[9%] top-[6%] rounded bg-midnight/65 px-1.5 py-0.5 text-[0.55rem] uppercase tracking-wider text-ivory">Sample art</span>}
    </div>
  );

  return (
    <div className={`relative [container-type:inline-size] ${className}`} style={{ transform: `rotate(${rotate}deg)` }}>
      {onExpand && photo.src && (
        <button type="button" onClick={onExpand} aria-label={`View photo full screen: ${photo.caption || "memory"}`} className="absolute left-[8%] top-[6%] z-10 flex h-9 w-9 items-center justify-center rounded-full bg-midnight/65 text-ivory backdrop-blur hover:bg-midnight/80">
          <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><path d="M12 3h5v5M8 17H3v-5M17 3l-5.5 5.5M3 17l5.5-5.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      )}
      {canFlip ? (
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          aria-pressed={flipped}
          className="block w-full text-left transition-transform duration-300 [transition-timing-function:var(--ease-bounce)] hover:-translate-y-1 active:scale-[0.97]"
          style={{ perspective: "900px" }}
        >
          <span className="sr-only">{flipped ? "Show the photo. " : "Read the hidden note. "}</span>
          <div className="relative w-full transition-transform duration-700 [transition-timing-function:var(--ease-soft)]" style={{ transformStyle: "preserve-3d", transform: flipped ? "rotateY(180deg)" : "none" }}>
            <div style={{ backfaceVisibility: "hidden", visibility: flipped ? "hidden" : "visible", transition: "visibility 0s linear 0.35s" }}>{face}</div>
            <div className="absolute inset-0 flex items-center justify-center bg-[#fffaf2] p-[12%] text-center shadow-soft" style={{ backfaceVisibility: "hidden", visibility: flipped ? "visible" : "hidden", transition: "visibility 0s linear 0.35s", transform: "rotateY(180deg)", backgroundImage: "url(/assets/paper-texture-320.webp)", backgroundSize: "cover" }}>
              <p className="hand text-[clamp(1.05rem,6cqw,1.5rem)] leading-snug text-plum">{note}</p>
            </div>
          </div>
        </button>
      ) : (
        face
      )}
    </div>
  );
}
