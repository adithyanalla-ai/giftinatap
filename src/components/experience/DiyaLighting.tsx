"use client";

import Image from "next/image";
import { useState } from "react";
import { usePrefersReducedMotion } from "@/components/ui/hooks";
import { v5 } from "@/lib/v5";
import { sfx } from "@/lib/sound";

/** Lamp (Asset 91A, 640x459) and its separate flame (91B, 287x869). The flame is scaled to ~36% of the lamp width in height and seated on the wick tip (measured), as % of the lamp box. */
const FLAME = { left: 90, top: -42, width: 11.9 };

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
      <div className="relative w-full" style={{ aspectRatio: "640 / 459" }}>
        {/* room glow */}
        <div aria-hidden className="pointer-events-none absolute -inset-[40%] rounded-full transition-opacity duration-[1400ms]" style={{ background: "radial-gradient(closest-side, rgba(255,196,110,0.55), rgba(255,150,70,0) 68%)", opacity: lit ? 1 : 0 }} />
        <button type="button" onClick={() => { if (!lit) sfx("ignite"); setLit((l) => !l); }} aria-pressed={lit} aria-label={lit ? "Extinguish the diya" : "Light the diya"} className="relative block h-full w-full outline-offset-8">
          <Image src={v5("lamp")} alt="A brass ceremonial lamp" width={640} height={459} sizes="380px" className="h-full w-full drop-shadow-[0_18px_18px_rgba(36,29,53,0.35)]" />
        </button>
        {/* flame (Asset 91B): its own layer, positioned from the manifest; flickers while lit */}
        <span aria-hidden className="pointer-events-none absolute transition-all duration-700" style={{ left: `${FLAME.left}%`, top: `${FLAME.top}%`, width: `${FLAME.width}%`, aspectRatio: "287 / 869", opacity: lit ? 1 : 0, transform: lit ? "scale(1)" : "scale(0.15)", transformOrigin: "50% 100%" }}>
          <span className="flame absolute inset-0 block" style={{ ["--fd" as string]: "1.7s", filter: "drop-shadow(0 0 14px rgba(255,190,100,.85))" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={v5("flame")} alt="" width={287} height={869} draggable={false} className="h-full w-full" />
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
        {lit ? <p key="m" className={`note-in font-heading text-xl italic ${ink}`}>{message}</p> : <p className={`text-sm font-medium ${dark ? "text-ivory/80" : "text-charcoal/80"}`}>{hint}</p>}
      </div>
    </div>
  );
}
