"use client";

import Image from "next/image";
import { useState } from "react";
import { usePrefersReducedMotion } from "@/components/ui/hooks";

/** Wick tip on the supplied diya (Asset 30, trimmed 1012x561), measured from the artwork. */
const WICK = { x: 98, y: 11 };

/**
 * Tap-to-light brass diya. Flame, warm room-glow and brass reflection are generated separately
 * from the artwork. Message content is configurable (never hard-coded into unrelated templates).
 */
export function DiyaLighting({ message = "May this light welcome every good beginning.", hint = "Tap the diya to light it", dark = false, className = "" }: { message?: string; hint?: string; dark?: boolean; className?: string }) {
  const reduced = usePrefersReducedMotion();
  const [lit, setLit] = useState(false);
  const ink = dark ? "text-ivory" : "text-plum";
  return (
    <div className={`relative mx-auto flex w-full max-w-[380px] flex-col items-center ${className}`}>
      <div className="relative w-full" style={{ aspectRatio: "1012 / 561" }}>
        {/* room glow */}
        <div aria-hidden className="pointer-events-none absolute -inset-[40%] rounded-full transition-opacity duration-[1400ms]" style={{ background: "radial-gradient(closest-side, rgba(255,196,110,0.55), rgba(255,150,70,0) 68%)", opacity: lit ? 1 : 0 }} />
        <button type="button" onClick={() => setLit((l) => !l)} aria-pressed={lit} aria-label={lit ? "Extinguish the diya" : "Light the diya"} className="relative block h-full w-full outline-offset-8">
          <Image src="/assets/v2/diya.webp" alt="A brass ceremonial diya" width={1012} height={561} sizes="380px" className="h-full w-full drop-shadow-[0_18px_18px_rgba(36,29,53,0.35)]" />
          {/* warm reflection on the brass: gold light masked to the artwork's own alpha */}
          <span aria-hidden className="absolute inset-0 transition-opacity duration-[1400ms]" style={{ opacity: lit ? 0.75 : 0, mixBlendMode: "soft-light", background: "radial-gradient(60% 60% at 80% 12%, #fff2c2 0%, rgba(255,190,90,0.0) 70%)", WebkitMaskImage: "url(/assets/v2/diya.webp)", maskImage: "url(/assets/v2/diya.webp)", WebkitMaskSize: "100% 100%", maskSize: "100% 100%" }} />
        </button>
        {/* flame */}
        <span aria-hidden className="pointer-events-none absolute" style={{ left: `${WICK.x}%`, top: `${WICK.y}%`, transform: "translate(-50%, -100%)" }}>
          <span className="relative block transition-all duration-700" style={{ width: "clamp(14px,3.6cqw,26px)", height: "clamp(22px,6cqw,42px)", fontSize: 0, opacity: lit ? 1 : 0, transform: lit ? "scale(1)" : "scale(0.2)", transformOrigin: "50% 100%" }}>
            <span className="flame absolute inset-0 block" style={{ ["--fd" as string]: "1.7s", borderRadius: "50% 50% 50% 50% / 62% 62% 38% 38%", background: "radial-gradient(ellipse at 50% 78%, #fff6cf 0%, #ffd36e 34%, #ff9d4a 68%, rgba(255,120,60,0) 100%)", boxShadow: "0 0 14px 4px rgba(255,190,100,0.6)", clipPath: "polygon(50% 0%, 88% 55%, 80% 90%, 50% 100%, 20% 90%, 12% 55%)" }} />
          </span>
        </span>
        {/* delicate drifting petals once lit */}
        {lit && !reduced && (
          <div aria-hidden className="pointer-events-none absolute -inset-x-[10%] -top-[60%] bottom-0 overflow-hidden">
            {[1, 4, 6, 8, 3].map((p, k) => (
              <span key={k} className="petal absolute top-0 block" style={{ left: `${10 + k * 19}%`, width: 18 + (k % 3) * 6, ["--delay" as string]: `${k * 0.7}s`, ["--dur" as string]: `${9 + k}s`, ["--sway" as string]: `${k % 2 ? 36 : -36}px`, opacity: 0.9 }}>
                <Image src={`/assets/v2/petal-${p}.webp`} alt="" width={160} height={160} sizes="28px" className="h-auto w-full" />
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="mt-6 min-h-[4.5rem] text-center" role="status" aria-live="polite">
        {lit ? <p key="m" className={`note-in font-heading text-xl italic ${ink}`}>{message}</p> : <p className={`text-sm font-medium ${dark ? "text-ivory/80" : "text-charcoal/70"}`}>{hint}</p>}
      </div>
    </div>
  );
}
