"use client";

import Image from "next/image";
import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from "react";
import { Art } from "@/components/ui/Art";
import { whoosh } from "@/lib/sound";
import { usePrefersReducedMotion } from "@/components/ui/hooks";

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

export type EnvelopeStage = "closed" | "anticipating" | "lifting" | "open";


export interface EnvelopeHandle { reset: () => void }

/**
 * Wax-sealed envelope that opens in correctly ordered layers:
 * interior (Asset 28) → flap (Asset 21, passes behind) → HTML letter → front pocket (Asset 28 clipped) .
 * `children` is the letter content (sized in container-query units, so it scales with the envelope).
 */
export const EnvelopeReveal = forwardRef<EnvelopeHandle, { children: React.ReactNode; onOpening?: () => void; onOpened?: () => void; onReset?: () => void; hint?: string; ariaLabel?: string; priority?: boolean }>(function EnvelopeReveal({ priority, children, onOpening, onOpened, onReset, hint = "Tap the wax seal", ariaLabel = "Tap the wax seal to open the envelope" }, ref) {
  const reduced = usePrefersReducedMotion();
  const [stage, setStage] = useState<EnvelopeStage>("closed");
  const [flapBehind, setFlapBehind] = useState(false);
  const [letterUp, setLetterUp] = useState(false);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);
  const later = (fn: () => void, ms: number) => void timers.current.push(window.setTimeout(fn, ms));

  const openIt = () => {
    if (stage !== "closed") return;
    whoosh("paper");
    onOpening?.();
    if (reduced) {
      setStage("open"); setFlapBehind(true); setLetterUp(true); onOpened?.();
      return;
    }
    // 1-2: a short anticipation (the envelope presses down and the seal catches the light), then the flap lifts.
    setStage("anticipating");
    later(() => setStage("lifting"), 300);
    later(() => setFlapBehind(true), 780);
    later(() => setLetterUp(true), 1200);
    later(() => setStage("open"), 1300);
    later(() => onOpened?.(), 2700);
  };
  const reset = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    setLetterUp(false); setFlapBehind(false); setStage("closed");
    onReset?.();
  };
  useImperativeHandle(ref, () => ({ reset }));

  const layered = stage !== "closed" && stage !== "anticipating";
  const ease = "cubic-bezier(.45,.05,.25,1)";
  const canvasStyle: React.CSSProperties = { left: `${CANVAS15.left}%`, top: `${CANVAS15.top}%`, width: `${CANVAS15.w}%`, height: `${CANVAS15.h}%` };

  return (
    <div className="mx-auto w-full max-w-[600px] [container-type:inline-size]">
      {/* headroom: the flap and letter rise above the envelope body */}
      <div className="relative" style={{ paddingTop: "42%" }}>
        <div className="relative w-full" style={{ aspectRatio: String(BOX_RATIO), perspective: "1800px" }}>
          <div aria-hidden className="absolute left-[8%] top-[84%] h-[9%] w-[84%] rounded-[50%] bg-plum/25 blur-xl" />
          {/* The open-state stack is mounted from the start (hidden, images loaded eagerly) so nothing pops in or loads late,
              and the flap starts from its closed angle so it really rotates. It becomes visible as the closed artwork fades. */}
          <div aria-hidden={!layered} className="absolute inset-0" style={{ perspective: "1800px", opacity: layered ? 1 : 0, transition: reduced ? "none" : "opacity 140ms linear", pointerEvents: "none" }}>
              {/* 1. interior + back of the envelope (Asset 28) */}
              <div className="absolute inset-0" style={{ zIndex: 1 }}>
                <Image src="/assets/v2/envelope-pocket.webp" alt="" width={1278} height={833} sizes="(min-width:640px) 600px, 92vw" loading="eager" className="h-full w-full" />
              </div>

              {/* 2. the flap (Asset 21): front face = artwork, back face = clean paper */}
              <div
                className="absolute"
                style={{
                  ...canvasStyle,
                  zIndex: flapBehind ? 2 : 6,
                  transformStyle: "preserve-3d",
                  transformOrigin: `50% ${HINGE15}%`,
                  transform: layered ? "rotateX(-180deg)" : "rotateX(0deg)",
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

              {/* 3. the letter: an independently rendered HTML layer, clipped at the envelope's bottom edge so it can never hang below the pocket */}
              <div className="absolute inset-0" style={{ zIndex: 4, clipPath: "inset(-150% -10% 13% -10%)", pointerEvents: "none" }}>
              <div
                className="absolute left-[12%] w-[76%] overflow-hidden rounded-[3px] text-left shadow-[0_10px_30px_-10px_rgba(36,29,53,0.45)]"
                style={{
                  top: "64%",
                  height: "74%",
                  backgroundColor: "#fffaf2",
                  backgroundImage: "url(/assets/paper-texture-640.webp)",
                  backgroundSize: "cover",
                  transform: letterUp ? "translateY(-134%)" : "none",
                  transition: reduced ? "none" : "transform 1.25s cubic-bezier(.22,1,.36,1)",
                }}
              >
                <div className="px-[7%] pt-[7%]" aria-hidden={!letterUp}>{children}</div>
              </div>
              </div>

              {/* 4. front pocket (Asset 28 clipped below the V) + ribbon tails */}
              <div className="absolute inset-0" style={{ zIndex: 5, clipPath: POCKET_CLIP }}>
                <Image src="/assets/v2/envelope-pocket.webp" alt="" width={1278} height={833} sizes="(min-width:640px) 600px, 92vw" loading="eager" className="h-full w-full" />
              </div>
          </div>
          {/* Closed, wax-sealed state: the real Asset 15 on the shared canvas; fades out as the flap lifts */}
          <div className={`absolute ${stage === "anticipating" ? "env-anticipate" : ""}`} style={{ ...canvasStyle, zIndex: 7, opacity: layered ? 0 : 1, transition: reduced ? "none" : "opacity 260ms ease-out", pointerEvents: "none" }}>
              {stage === "anticipating" && <span aria-hidden className="env-seal-glint absolute left-[44%] top-[56%] h-[12%] w-[12%] rounded-full" />}
              <Art asset="envelope" alt="" priority={priority} sizes="(min-width:640px) 640px, 100vw" className="h-full w-full drop-shadow-[0_22px_22px_rgba(107,54,87,0.22)]" />
            </div>
          


          <button type="button" onClick={openIt} disabled={stage !== "closed"} aria-label={stage === "closed" ? ariaLabel : "Envelope opening"} className="absolute inset-x-[8%] top-[6%] z-[8] h-[84%] cursor-pointer rounded-xl disabled:pointer-events-none" />
          <div aria-hidden className="pointer-events-none absolute left-0 right-0 top-[96%] z-[8] flex justify-center transition-opacity duration-300" style={{ opacity: stage === "closed" ? 1 : 0 }}>
            <span className="hint-bob inline-flex items-center gap-2 rounded-full border border-plum/15 bg-ivory/90 px-4 py-1.5 text-[0.8rem] font-medium tracking-wide text-plum shadow-soft"><span className="h-1.5 w-1.5 rounded-full bg-peach" />{hint}</span>
          </div>
        </div>
      </div>
    </div>
  );
});
