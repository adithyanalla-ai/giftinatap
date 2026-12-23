"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import { usePrefersReducedMotion } from "@/components/ui/hooks";
import { PetalDrift } from "./RoyalDoors";
import { useScene, type ScenePhase } from "./useScene";
import { chime, whoosh } from "@/lib/sound";

/**
 * Full-viewport cinematic wedding entrance. The two original door leaves form an
 * architectural portal sized by the real artwork ratio (626x1699 per leaf, so no
 * stretching). On tap the doors anticipate, light spills from the seam, the leaves
 * swing from their outer hinges, the wall dissolves and the venue scales toward the
 * viewer; couple names, message, date and family then rise in over the venue.
 * The same component renders in sample, editor and recipient modes.
 */
const RATIO = (626 * 2) / 1699;

type Props = {
  names: [string, string];
  kicker?: string;
  script?: string;
  message?: string;
  dateText?: string;
  timeText?: string;
  family?: ReactNode;
  backdrop?: string;
  onPhase?: (p: ScenePhase) => void;
  /** Bump to return to the closed entrance without touching the content. */
  scene: ReturnType<typeof useScene>;
  /** Fit inside a parent box (homepage showcase) instead of filling the viewport. */
  contained?: boolean;
  /** Shown after the reveal in contained mode (instead of the "Scroll to continue" hint). */
  actions?: ReactNode;
  /** Camera push-in factor once the doors open (default 1.14). */
  zoom?: number;
};

export function WeddingEntrance({ names, kicker, script, message, dateText, timeText, family, backdrop = "/assets/world-wedding.webp", scene, contained = false, actions, zoom = 1.14 }: Props) {
  const reduced = usePrefersReducedMotion();
  const { phase, start, skip, replay } = scene;
  // The standalone entrance is the page's h1; the homepage showcase sits under the page's own h1, so it is a level-3 heading.
  const Heading = (contained ? "h3" : "h1") as "h1" | "h3";
  const closed = phase === "closed" || phase === "anticipating";
  const going = phase === "opening" || phase === "revealed";
  const done = phase === "revealed";
  const ease = "cubic-bezier(0.22, 0.8, 0.28, 1)";
  const d = (ms: number) => (reduced ? 0 : ms);
  const rise = (delayMs: number): React.CSSProperties => ({
    opacity: going ? 1 : 0,
    transform: going ? "none" : "translateY(18px)",
    transition: `opacity ${d(700)}ms ${ease} ${going ? d(delayMs) : 0}ms, transform ${d(700)}ms ${ease} ${going ? d(delayMs) : 0}ms`,
  });

  return (
    <section aria-label="Wedding invitation entrance" className={`relative isolate w-full overflow-hidden bg-[#2a0b17] [contain:paint] ${contained ? "h-full" : "h-[100svh] min-h-[560px]"}`} style={{ ["--wh" as string]: contained ? "100cqh" : "100svh", ...(contained ? { containerType: "size" } : {}) }} data-phase={phase} data-contained={contained || undefined}>
      {/* venue: dominant scene once the doors open */}
      <div aria-hidden className="absolute inset-0 [backface-visibility:hidden]" style={{ transform: going ? `scale(${zoom}) translateZ(0)` : "scale(1) translateZ(0)", transition: `transform ${d(2600)}ms ${ease}`, willChange: going && !done ? "transform" : undefined }}>
        <Image src={backdrop} alt="" fill priority sizes="100vw" className="object-cover" style={{ objectPosition: "50% 38%" }} />
      </div>
      <div aria-hidden className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(42,11,23,0.4) 0%, rgba(42,11,23,0.32) 45%, rgba(42,11,23,0.78) 100%)", opacity: going ? 1 : 0, transition: `opacity ${d(1400)}ms ease ${d(600)}ms` }} />

      {/* palace wall: dissolves as the doors open */}
      <div aria-hidden className="absolute inset-0" style={{ background: "radial-gradient(75% 60% at 50% 45%, #6a1c37 0%, #3b0f20 62%, #25070f 100%)", opacity: going ? 0 : 1, transition: `opacity ${d(1300)}ms ease ${d(700)}ms` }}>
        {/* a custom venue shows through, dimmed and softened, around the closed doors so they never sit in a bare maroon column */}
        {backdrop !== "/assets/world-wedding.webp" && (
          <>
            <Image src={backdrop} alt="" fill sizes="100vw" className="object-cover blur-[6px] scale-105" style={{ objectPosition: "50% 38%" }} />
            <div className="absolute inset-0 bg-[#25070f]/72" />
          </>
        )}
        {contained && (
          <>
            <Image src="/assets/v25/bg-maroon.webp" alt="" fill sizes="(min-width:1024px) 1100px, 100vw" className="object-cover opacity-80 mix-blend-soft-light" />
            <Image src="/assets/v25/floral-corner.webp" alt="" width={420} height={420} sizes="30vw" className="absolute -left-[3%] -top-[4%] h-auto w-[30%] max-w-[360px] -scale-y-100" />
            <Image src="/assets/v25/floral-corner.webp" alt="" width={420} height={420} sizes="30vw" className="absolute -right-[3%] -top-[4%] h-auto w-[30%] max-w-[360px] -scale-100" />
            <Image src="/assets/v2/diya.webp" alt="" width={300} height={166} sizes="16vw" className="absolute bottom-[6%] left-[6%] h-auto w-[14%] max-w-[150px] drop-shadow-[0_10px_16px_rgba(0,0,0,0.5)]" />
            <Image src="/assets/v2/diya.webp" alt="" width={300} height={166} sizes="16vw" className="absolute bottom-[6%] right-[6%] h-auto w-[14%] max-w-[150px] -scale-x-100 drop-shadow-[0_10px_16px_rgba(0,0,0,0.5)]" />
          </>
        )}
      </div>

      {/* doors */}
      <div className="absolute inset-0 flex items-center justify-center" style={{ perspective: "1600px" }}>
        <div className="relative shrink-0" style={{ width: `calc(var(--wh) * ${RATIO})`, aspectRatio: String(RATIO) }}>
          {/* gold casing */}
          <div aria-hidden className="absolute -inset-[1.6%] rounded-t-[2rem]" style={{ background: "linear-gradient(145deg,#f3dc9f,#b98f3e 45%,#f1dc9d)", opacity: going ? 0 : 1, transition: `opacity ${d(900)}ms ease ${d(900)}ms`, boxShadow: "0 0 80px rgba(243,220,159,0.25)" }} />
          {/* seam light */}
          <div aria-hidden className="absolute inset-y-0 left-1/2 z-[1] w-[14%] -translate-x-1/2" style={{ background: "linear-gradient(90deg, transparent, rgba(255,226,160,0.55) 30%, rgba(255,236,190,0.95) 50%, rgba(255,226,160,0.55) 70%, transparent)", opacity: phase === "closed" ? 0.22 : going ? 0 : 0.95, transition: `opacity ${phase === "anticipating" ? 200 : d(1000)}ms ease ${going ? d(500) : 0}ms` }} />
          {(["left", "right"] as const).map((side) => {
            const left = side === "left";
            const rot = left ? 88 : -88;
            const nudge = left ? 2.5 : -2.5;
            const angle = going ? rot : phase === "anticipating" ? nudge : 0;
            return (
              <div
                key={side}
                aria-hidden
                className={`absolute top-0 z-[2] h-full w-1/2 overflow-hidden rounded-t-[1.6rem] ${left ? "left-0" : "right-0"}`}
                style={{
                  transformOrigin: left ? "0% 50%" : "100% 50%",
                  transform: `rotateY(${angle}deg)`,
                  transition: phase === "anticipating" ? "transform 200ms ease-out" : `transform ${d(1500)}ms cubic-bezier(0.45,0.05,0.25,1) ${going ? d(80) : 0}ms, opacity ${d(500)}ms ease ${going ? d(1300) : 0}ms`,
                  opacity: going ? 0 : 1,
                  backfaceVisibility: "hidden",
                  willChange: phase === "opening" || phase === "anticipating" ? "transform" : undefined,
                }}
              >
                <Image src={`/assets/v2/door-${side}.webp`} alt="" width={626} height={1699} priority sizes="(min-width:1024px) 340px, 50vw" className="h-full w-full object-fill" />
                <span className="absolute inset-0" style={{ background: `linear-gradient(${left ? 90 : 270}deg, rgba(36,29,53,0), rgba(36,29,53,0.6))`, opacity: going ? 1 : 0, transition: `opacity ${d(1300)}ms ease` }} />
              </div>
            );
          })}
        </div>
      </div>

      {going && !reduced && <PetalDrift />}

      {/* entrance cover copy */}
      <div className="absolute inset-x-0 top-0 z-[3] px-6 pb-16 pt-[max(2.5rem,6svh)] text-center text-[#fdf3e3]" style={{ background: "linear-gradient(180deg, rgba(37,7,15,0.92), rgba(37,7,15,0))", opacity: closed ? 1 : 0, transition: `opacity ${d(350)}ms ease`, pointerEvents: "none" }} aria-hidden={!closed}>
        {script && <p className="telugu text-xl text-[#e2bc76]">{script}</p>}
        <p className="font-heading text-[clamp(1.5rem,5vw,2.4rem)] font-light italic">You are warmly invited</p>
      </div>
      {closed && (
        <button type="button" data-intro-gate onClick={() => { whoosh("door"); window.setTimeout(() => chime([523, 784]), 1500); start(); }} disabled={phase !== "closed"} aria-label="Tap to enter the wedding invitation" className="absolute inset-0 z-[4] flex cursor-pointer items-end justify-center pb-[max(2.5rem,7svh)] outline-offset-[-8px]">
          <span className="rounded-full bg-[#e2bc76] px-7 py-3 text-sm font-medium tracking-wide text-midnight shadow-object transition-transform active:scale-95">Tap to enter</span>
        </button>
      )}

      {/* invitation reveal over the venue */}
      <div className="absolute inset-0 z-[3] flex flex-col items-center justify-center px-6 text-center text-[#fdf3e3]" aria-hidden={!going} style={{ pointerEvents: "none" }}>
        <div style={rise(1300)}>
          {kicker && <p className="text-xs uppercase tracking-[0.35em] text-[#f6dca0] [text-shadow:0_1px_10px_rgba(30,8,10,.85)]">{kicker}</p>}
          <Heading className="mt-3 font-heading font-light leading-[0.95]" style={{ fontSize: contained ? "clamp(2.1rem,6.4cqw,4.6rem)" : "clamp(2.6rem,10vw,5.5rem)" }}>
            {names[0]}
            <span className="block text-[0.32em] italic text-[#e2bc76]">and</span>
            {names[1]}
          </Heading>
        </div>
        {message && <p className="mt-5 max-w-md font-heading text-lg italic leading-relaxed sm:text-xl" style={rise(1650)}>{message}</p>}
        {(dateText || timeText) && (
          <p className="mt-5 text-sm uppercase tracking-[0.22em] text-[#f6dca0] [text-shadow:0_1px_10px_rgba(30,8,10,.85)]" style={rise(1950)}>{[dateText, timeText].filter(Boolean).join(" · ")}</p>
        )}
        {family && <div className="mt-4 max-w-md text-sm text-[#fdf3e3]/85" style={rise(2250)}>{family}</div>}
        {contained && actions ? (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3" style={{ ...rise(2600), pointerEvents: going ? "auto" : "none" }} inert={!going}>{actions}</div>
        ) : (
          <p className="absolute bottom-[max(1.5rem,4svh)] text-xs text-[#fdf3e3]/70" style={{ ...rise(2600), pointerEvents: "none" }}>Scroll to continue</p>
        )}
      </div>

      {/* controls */}
      {closed && (
        <button type="button" onClick={skip} className="absolute right-4 top-4 z-[5] min-h-11 rounded-full px-4 text-xs text-[#fdf3e3]/80 underline underline-offset-4" style={{ top: "max(1rem, env(safe-area-inset-top))" }}>View invitation</button>
      )}
      {done && (
        <button type="button" onClick={replay} className="absolute bottom-3 right-3 z-[5] min-h-11 rounded-full bg-midnight/40 px-4 text-xs text-[#fdf3e3]/85 backdrop-blur">Replay entrance</button>
      )}
    </section>
  );
}
