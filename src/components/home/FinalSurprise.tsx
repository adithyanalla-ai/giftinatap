"use client";

import { useEffect, useRef, useState } from "react";
import { Art, Sprite } from "@/components/ui/Art";
import { Reveal } from "@/components/ui/Reveal";
import { usePrefersReducedMotion } from "@/components/ui/hooks";
import { FilterLink } from "./FilterLink";

/**
 * Flap geometry measured from the supplied artwork (Asset 21 over Asset 15 share
 * one 1374x1145 canvas). Percentages of the envelope image box. The polygon is
 * dilated ~5px so no sliver of the baked-in flap peeks out when the real flap
 * layer lifts.
 */
const FLAP: [number, number][] = [
  [10.04, 16.42], [11.94, 25.41], [41.99, 55.2], [42.8, 64.5], [45.2, 67.2], [49.2, 67.9],
  [53.2, 67.2], [55.5, 64.5], [55.09, 56.24], [86.9, 26.55], [89.88, 17.73], [89.01, 16.07],
];
const HINGE = 16.4; // y of the flap's top edge

const poly = (pts: [number, number][]) => `polygon(${pts.map(([x, y]) => `${x}% ${y}%`).join(",")})`;
const FLAP_CLIP = poly(FLAP);
/** Front panel = everything except the flap triangle. */
const FRONT_CLIP = poly([
  [0, 0], [0, 100], [100, 100], [100, 0], [89.01, 14], ...[...FLAP].reverse(), [10.04, 14],
]);
// Back face of the lifted flap: the flap shape mirrored about the hinge, in its own box.
const BACK_TOP = -34; // box spans y = -34% .. 17% of the envelope box
const BACK_H = 51;
const BACK_CLIP = poly(
  FLAP.map(([x, y]) => [x, ((2 * HINGE - y - BACK_TOP) / BACK_H) * 100] as [number, number]),
);
const BACK_ORIGIN_Y = ((HINGE - BACK_TOP) / BACK_H) * 100;

type Stage = "closed" | "opening" | "open";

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
      later(() => setShowCta(true), 200);
      return;
    }
    setStage("opening");
    later(() => setFlapBehind(true), 460);
    later(() => setLetterUp(true), 850);
    later(() => setStage("open"), 1000);
    later(() => setShowCta(true), 2100);
  };

  const reset = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    setShowCta(false);
    setLetterUp(false);
    setFlapBehind(false);
    setStage("closed");
  };

  const flapOpen = stage !== "closed";

  return (
    <section
      id="final-surprise"
      aria-labelledby="final-title"
      className="relative overflow-hidden px-5 pb-24 pt-20 sm:px-8 sm:pb-32 sm:pt-28"
      style={{ background: "linear-gradient(180deg,#fff8f0 0%, #f6d9e3 55%, #dcd3f5 140%)" }}
    >
      <div className="mx-auto max-w-3xl text-center">
        <Reveal>
          <p className="text-[0.78rem] font-medium uppercase tracking-[0.22em] text-plum/70">The final surprise</p>
          <h2 id="final-title" className="mt-3 text-4xl font-medium leading-[1.05] text-midnight sm:text-5xl lg:text-6xl">
            Someone is waiting for their <em className="italic text-plum">little surprise.</em>
          </h2>
        </Reveal>

        <div className="mx-auto mt-2 w-full max-w-[560px] [container-type:inline-size]">
          {/* headroom for the lifted flap and rising letter */}
          <div className="relative pt-[30%]" style={{ perspective: "1600px" }}>
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[30%]">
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
            <div className="relative w-full" style={{ aspectRatio: "1374 / 1145" }}>
              {/* ground shadow */}
              <div aria-hidden className="absolute left-[12%] top-[86%] h-[7%] w-[76%] rounded-[50%] bg-plum/25 blur-xl" />

              {/* inside of the envelope, visible once the flap lifts */}
              <div
                aria-hidden
                className="absolute inset-0"
                style={{ clipPath: FLAP_CLIP, background: "linear-gradient(180deg,#d9c7ac 0%,#e9dcc6 45%,#f0e6d4 100%)", zIndex: 1 }}
              />

              {/* the letter */}
              <div
                className="absolute left-[15%] w-[70%] overflow-hidden rounded-[3px] text-left shadow-[0_10px_30px_-10px_rgba(36,29,53,0.45)]"
                style={{
                  top: "20.4%",
                  height: "60%",
                  zIndex: 3,
                  backgroundColor: "#fffaf2",
                  backgroundImage: "url(/assets/paper-texture-640.webp)",
                  backgroundSize: "cover",
                  transform: letterUp ? "translateY(-55%)" : "none",
                  transition: reduced ? "none" : "transform 1.1s cubic-bezier(.22,1,.36,1)",
                }}
              >
                <div className="px-[7%] pt-[6%]" aria-hidden={!letterUp}>
                  <p className="hand text-[4.6cqw] leading-none text-plum">Dear you,</p>
                  <p className="mt-[2.2cqw] font-heading text-[4.5cqw] italic leading-[1.25] text-midnight">
                    The best gifts aren&apos;t always things. Sometimes, they&apos;re feelings.
                  </p>
                  <p className="hand mt-[2.4cqw] text-[4.2cqw] leading-none text-plum/80">with love, GiftInATap</p>
                </div>
              </div>

              {/* front of the envelope (Asset 15); the flap area is cut away once opening */}
              <div className="absolute inset-0" style={{ zIndex: 4, clipPath: flapOpen ? FRONT_CLIP : undefined }}>
                <Art asset="envelope" alt="" sizes="(min-width:640px) 560px, 92vw" className="h-full w-full drop-shadow-[0_22px_22px_rgba(107,54,87,0.22)]" />
              </div>

              {/* the flap: Asset 21 on the front face, paper inside on the back face */}
              <div
                className="absolute inset-0"
                style={{
                  zIndex: flapBehind ? 2 : 5,
                  transformStyle: "preserve-3d",
                  transformOrigin: `50% ${HINGE}%`,
                  transform: flapOpen ? "rotateX(-180deg)" : "none",
                  transition: reduced ? "none" : "transform 0.95s cubic-bezier(.45,.05,.25,1)",
                  pointerEvents: "none",
                }}
              >
                <div className="absolute inset-0" style={{ backfaceVisibility: "hidden" }}>
                  <Art asset="envelopeFlap" alt="" sizes="(min-width:640px) 560px, 92vw" className="h-full w-full" />
                </div>
                <div
                  className="absolute inset-x-0"
                  style={{
                    top: `${BACK_TOP}%`,
                    height: `${BACK_H}%`,
                    backfaceVisibility: "hidden",
                    transformOrigin: `50% ${BACK_ORIGIN_Y}%`,
                    transform: "rotateX(180deg)",
                    clipPath: BACK_CLIP,
                    background: "linear-gradient(0deg,#e3d2b7,#efe4d1 70%)",
                  }}
                />
              </div>

              {/* the real control */}
              <button
                type="button"
                onClick={openIt}
                disabled={stage !== "closed"}
                aria-label={stage === "closed" ? "Tap to open the envelope" : "Envelope opened"}
                className="absolute inset-x-[8%] top-[14%] z-[6] h-[72%] cursor-pointer rounded-xl disabled:cursor-default"
              />
              <div
                aria-hidden
                className="pointer-events-none absolute left-0 right-0 top-[94%] z-[6] flex justify-center transition-opacity duration-300"
                style={{ opacity: stage === "closed" ? 1 : 0 }}
              >
                <span className="hint-bob inline-flex items-center gap-2 rounded-full border border-plum/15 bg-ivory/90 px-4 py-1.5 text-[0.8rem] font-medium tracking-wide text-plum shadow-soft">
                  <span className="h-1.5 w-1.5 rounded-full bg-peach" />
                  Tap to open
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-12 min-h-[7.5rem]" role="status" aria-live="polite">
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
      </div>
    </section>
  );
}
