"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Art, Sprite } from "@/components/ui/Art";
import { Reveal } from "@/components/ui/Reveal";
import { usePrefersReducedMotion } from "@/components/ui/hooks";
import { FilterLink } from "./FilterLink";

/**
 * ENVELOPE GEOMETRY (all measured from the real files — see scripts notes)
 * Reference box = Asset 28 (open envelope pocket, 1278x833). Asset 15 (closed envelope) and
 * Asset 21 (isolated flap) share one 1374x1145 canvas; their paper body was measured at
 * x148–1220 / y197–950 vs Asset 28's body x95–1182 / y2–739, so the closed/flap canvas is placed
 * at 109.0% x 134.6% of the reference box, offset (-4.31%, -22.9%), which lands the bodies exactly.
 *
 * Layer order (back to front):  interior+back (28)  →  flap (behind once lifted)  →  letter  →  front pocket (28, clipped below the V)  →  closed envelope image (until opened)
 */
const BOX_RATIO = 1278 / 833;
const CANVAS15 = { left: -4.31, top: -22.9, w: 109.0, h: 134.6 };
const HINGE15 = 16.8; // y of the flap's top edge in Asset 21/15 canvas (%)
// Flap polygon in canvas coordinates (V edges extended to the apex so the seal is excluded from the back face).
const FLAP_POLY = "polygon(10.5% 16.4%, 12.4% 25.4%, 49.2% 62.3%, 86.6% 25.4%, 89.5% 16.4%)";
// Front pocket: everything of Asset 28 below the V opening (apex 50%/62%), ribbons included.
const POCKET_CLIP = "polygon(0% 10.5%, 7.4% 10.5%, 50% 62.4%, 92.6% 10.5%, 100% 10.5%, 100% 100%, 0% 100%)";

type Stage = "closed" | "lifting" | "open";

export function FinalSurprise() {
  const reduced = usePrefersReducedMotion();
  const [stage, setStage] = useState<Stage>("closed");
  const [flapBehind, setFlapBehind] = useState(false);
  const [letterUp, setLetterUp] = useState(false);
  const [showCta, setShowCta] = useState(false);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);
  const later = (fn: () => void, ms: number) => void timers.current.push(window.setTimeout(fn, ms));

  const openIt = () => {
    if (stage !== "closed") return;
    if (reduced) {
      setStage("open");
      setFlapBehind(true);
      setLetterUp(true);
      setShowCta(true);
      return;
    }
    setStage("lifting"); // swaps to the layered envelope; flap starts to rotate
    later(() => setFlapBehind(true), 480); // flap passes vertical: now sits behind the letter
    later(() => setLetterUp(true), 900);
    later(() => setStage("open"), 1000);
    later(() => setShowCta(true), 2300);
  };

  const reset = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    setShowCta(false);
    setLetterUp(false);
    setFlapBehind(false);
    setStage("closed");
  };

  const layered = stage !== "closed";
  const flapUp = stage !== "closed";
  const ease = "cubic-bezier(.45,.05,.25,1)";
  const canvasStyle: React.CSSProperties = { left: `${CANVAS15.left}%`, top: `${CANVAS15.top}%`, width: `${CANVAS15.w}%`, height: `${CANVAS15.h}%` };

  return (
    <section
      id="final-surprise"
      aria-labelledby="final-title"
      className="relative overflow-hidden px-5 pb-20 pt-20 sm:px-8 sm:pb-28 sm:pt-28"
      style={{ background: "linear-gradient(180deg,#fff8f0 0%, #f6d9e3 55%, #dcd3f5 140%)" }}
    >
      <div className="mx-auto max-w-3xl text-center">
        <Reveal>
          <p className="text-[0.78rem] font-medium uppercase tracking-[0.22em] text-plum/70">The final surprise</p>
          <h2 id="final-title" className="mt-3 text-4xl font-medium leading-[1.05] text-midnight sm:text-5xl lg:text-6xl">
            Someone is waiting for their <em className="italic text-plum">little surprise.</em>
          </h2>
        </Reveal>

        <div className="mx-auto mt-6 w-full max-w-[600px] [container-type:inline-size]">
          {/* headroom: the letter rises ~45% of the envelope height above the body */}
          <div className="relative" style={{ paddingTop: "42%" }}>
            <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[22%]">
              {[
                { n: "el-star-gold", l: 6, t: 30, w: 8, d: "0s" },
                { n: "el-heart-pink", l: 84, t: 22, w: 9, d: "-2s" },
                { n: "el-sparkle", l: 20, t: 6, w: 5, d: "-1s" },
                { n: "el-flower-pink", l: 90, t: 62, w: 8, d: "-3s" },
              ].map((s) => (
                <span key={s.n} className="float absolute block" style={{ left: `${s.l}%`, top: `${s.t}%`, width: `${s.w}%`, ["--delay" as string]: s.d, ["--amp" as string]: "8px" }}>
                  <Sprite name={s.n} sizes="48px" className="h-auto w-full" />
                </span>
              ))}
            </div>

            {/* reference box = Asset 28 */}
            <div className="relative w-full" style={{ aspectRatio: String(BOX_RATIO), perspective: "1800px" }}>
              <div aria-hidden className="absolute left-[8%] top-[84%] h-[9%] w-[84%] rounded-[50%] bg-plum/25 blur-xl" />

              {layered ? (
                <>
                  {/* 1. interior + back of the envelope (Asset 28) */}
                  <div className="absolute inset-0" style={{ zIndex: 1 }}>
                    <Image src="/assets/v2/envelope-pocket.webp" alt="" width={1278} height={833} sizes="(min-width:640px) 600px, 92vw" className="h-full w-full" />
                  </div>

                  {/* 2. the flap (Asset 21): front face = artwork, back face = clean paper */}
                  <div
                    className="absolute"
                    style={{
                      ...canvasStyle,
                      zIndex: flapBehind ? 2 : 6,
                      transformStyle: "preserve-3d",
                      transformOrigin: `50% ${HINGE15}%`,
                      transform: flapUp ? "rotateX(-180deg)" : "none",
                      transition: reduced ? "none" : `transform 0.95s ${ease}`,
                      pointerEvents: "none",
                    }}
                  >
                    <div className="absolute inset-0" style={{ backfaceVisibility: "hidden" }}>
                      <Art asset="envelopeFlap" alt="" sizes="(min-width:640px) 640px, 100vw" className="h-full w-full" />
                    </div>
                    <div
                      className="absolute inset-0"
                      style={{
                        backfaceVisibility: "hidden",
                        transform: "rotateY(180deg)",
                        clipPath: FLAP_POLY,
                        background: "linear-gradient(180deg,#e7d6bd 0%,#d8c3a5 100%)",
                      }}
                    />
                  </div>

                  {/* 3. the letter: an independently rendered HTML layer */}
                  <div
                    className="absolute left-[12%] w-[76%] overflow-hidden rounded-[3px] text-left shadow-[0_10px_30px_-10px_rgba(36,29,53,0.45)]"
                    style={{
                      zIndex: 4,
                      top: "64%",
                      height: "74%",
                      backgroundColor: "#fffaf2",
                      backgroundImage: "url(/assets/paper-texture-640.webp)",
                      backgroundSize: "cover",
                      transform: letterUp ? "translateY(-134%)" : "none",
                      transition: reduced ? "none" : "transform 1.25s cubic-bezier(.22,1,.36,1)",
                    }}
                  >
                    <div className="px-[7%] pt-[7%]" aria-hidden={!letterUp}>
                      <p className="hand text-[4.8cqw] leading-none text-plum">Dear you,</p>
                      <p className="mt-[2.4cqw] font-heading text-[4.6cqw] italic leading-[1.25] text-midnight">
                        The best gifts aren&apos;t always things. Sometimes, they&apos;re feelings.
                      </p>
                      <p className="hand mt-[2.6cqw] text-[4.3cqw] leading-none text-plum/80">with love, GiftInATap</p>
                    </div>
                  </div>

                  {/* 4. front pocket (Asset 28 clipped below the V) + ribbon tails */}
                  <div className="absolute inset-0" style={{ zIndex: 5, clipPath: POCKET_CLIP }}>
                    <Image src="/assets/v2/envelope-pocket.webp" alt="" width={1278} height={833} sizes="(min-width:640px) 600px, 92vw" className="h-full w-full" />
                  </div>
                </>
              ) : (
                /* Closed, wax-sealed state: the real Asset 15 on the shared canvas */
                <div className="absolute" style={{ ...canvasStyle, zIndex: 3 }}>
                  <Art asset="envelope" alt="" sizes="(min-width:640px) 640px, 100vw" className="h-full w-full drop-shadow-[0_22px_22px_rgba(107,54,87,0.22)]" />
                </div>
              )}

              {/* the real control: tap the wax seal / envelope */}
              <button
                type="button"
                onClick={openIt}
                disabled={stage !== "closed"}
                aria-label={stage === "closed" ? "Tap the wax seal to open the envelope" : "Envelope opened"}
                className="absolute inset-x-[8%] top-[6%] z-[8] h-[84%] cursor-pointer rounded-xl disabled:pointer-events-none"
              />
              <div aria-hidden className="pointer-events-none absolute left-0 right-0 top-[96%] z-[8] flex justify-center transition-opacity duration-300" style={{ opacity: stage === "closed" ? 1 : 0 }}>
                <span className="hint-bob inline-flex items-center gap-2 rounded-full border border-plum/15 bg-ivory/90 px-4 py-1.5 text-[0.8rem] font-medium tracking-wide text-plum shadow-soft">
                  <span className="h-1.5 w-1.5 rounded-full bg-peach" />
                  Tap the wax seal
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-14 min-h-[7.5rem]" role="status" aria-live="polite">
          <p className="sr-only">{letterUp ? "The best gifts aren't always things. Sometimes, they're feelings." : ""}</p>
          <div
            className="transition-all duration-700 [transition-timing-function:var(--ease-soft)]"
            style={{ opacity: showCta ? 1 : 0, transform: showCta ? "none" : "translateY(10px)", visibility: showCta ? "visible" : "hidden" }}
          >
            <FilterLink occasion="all" className="btn btn-primary !px-8 !py-3.5 text-base">
              Make Someone Smile
            </FilterLink>
            <div className="mt-3">
              <button type="button" onClick={reset} className="text-sm text-plum underline-offset-4 hover:underline">
                Close the envelope
              </button>
            </div>
          </div>
        </div>

        {/* The CTA must stay usable even if the animation is skipped. */}
        {!showCta && (
          <p className="mt-2 text-sm text-charcoal/60">
            Prefer to skip? <FilterLink occasion="all" className="text-plum underline underline-offset-4">Make Someone Smile</FilterLink>
          </p>
        )}
      </div>
    </section>
  );
}
