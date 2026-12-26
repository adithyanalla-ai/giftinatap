"use client";

import Link from "next/link";
import { sfx } from "@/lib/sound";
import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Art, Sprite } from "@/components/ui/Art";
import { usePrefersReducedMotion } from "@/components/ui/hooks";

type Phase = "idle" | "bounce" | "lift" | "open";

/**
 * Where the supplied layers sit relative to the closed-box frame.
 * Values were fitted by comparing the real artwork: the lid (Asset 20) is
 * placed at 0.88x so base + lid reproduces the closed box (Asset 01), and the
 * opened art (Asset 02) at 1.175x so its box body lands on the isolated base
 * (Asset 19). Percentages are of the (square) frame.
 */
const FRAME = { left: 4, top: 20, size: 76 };
const LID = { left: 6.06, top: -7.34, size: 88 };
const OPEN = { left: -7.65, top: -21.7, size: 117.5 };

interface Emerging {
  name: string;
  left: number;
  top: number;
  size: number;
  rot: number;
  delay: number;
}

const EMERGE: Emerging[] = [
  { name: "el-heart-pink", left: 84, top: 22, size: 10, rot: 10, delay: 0 },
  { name: "el-bow-lavender", left: 0, top: 62, size: 12, rot: -12, delay: 0.08 },
  { name: "el-star-lavender", left: 87, top: 44, size: 8, rot: 14, delay: 0.16 },
  { name: "el-flower-lavender", left: 10, top: 24, size: 9, rot: -8, delay: 0.24 },
  { name: "el-heart-peach", left: 30, top: 1, size: 8, rot: -10, delay: 0.32 },
];

const IDLE_DECOR = [
  { name: "el-star-gold", left: 4, top: 10, size: 9, delay: "0s", twinkle: false },
  { name: "el-sparkle", left: 20, top: 3, size: 6, delay: "1.2s", twinkle: true },
  { name: "el-flower-pink", left: 0, top: 40, size: 11, delay: "0.6s", twinkle: false },
];

const ORIGIN = { x: 42, y: 54 }; // centre of the box opening, % of stage

export function GiftBoxStage() {
  const reduced = usePrefersReducedMotion();
  const [phase, setPhase] = useState<Phase>("idle");
  const [armed, setArmed] = useState(false);
  const [showMessage, setShowMessage] = useState(false);
  const [wobble, setWobble] = useState(false);
  const timers = useRef<number[]>([]);

  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };
  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  // Load the animation layers after the hero is interactive (or on first intent).
  useEffect(() => {
    const arm = () => setArmed(true);
    type Idle = Window & {
      requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
      cancelIdleCallback?: (n: number) => void;
    };
    const w = window as Idle;
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(arm, { timeout: 1800 });
      return () => w.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(arm, 900);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => clearTimers, []);

  const unwrap = useCallback(() => {
    if (phase !== "idle") {
      setWobble(true);
      return;
    }
    sfx("giftOpen");
    setArmed(true);
    clearTimers();
    if (reduced) {
      setPhase("open");
      later(() => setShowMessage(true), 250);
      return;
    }
    setPhase("bounce");
    later(() => setPhase("lift"), 420);
    later(() => setPhase("open"), 1250);
    later(() => setShowMessage(true), 1900);
  }, [phase, reduced]);

  const replay = () => {
    clearTimers();
    setShowMessage(false);
    setPhase("idle");
  };

  const opened = phase === "open";
  const lifted = phase === "lift" || phase === "open";
  // The isolated base stays solid from the lift onwards: the opened artwork fades in on top of it, so the box body is never
  // semi-transparent (no ghosted double edges) at the hand-over from the lifting lid to the opened artwork.
  const composite = phase === "lift" || phase === "open";

  return (
    <div className="mx-auto w-full max-w-[580px]">
      <div className="relative aspect-square w-full select-none" data-stage>
        {/* Studio light and set dressing */}
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute -right-[6%] -top-[4%] h-[62%] w-[62%] rounded-full bg-blush/80 blur-3xl" />
          <div className="absolute -bottom-[6%] -left-[8%] h-[58%] w-[58%] rounded-full bg-lavender/70 blur-3xl" />
          <div className="absolute left-[14%] top-[26%] h-[56%] w-[56%] rounded-full bg-peach/30 blur-3xl" />
          <div className="absolute left-[12%] top-[6%] h-[40%] w-[60%] rounded-full bg-white/70 blur-2xl" />
        </div>

        {/* Floor shadow */}
        <div
          aria-hidden
          className="pointer-events-none absolute rounded-[50%] bg-plum/30 blur-xl"
          style={{ left: "10%", top: "92%", width: "66%", height: "6%" }}
        />

        {/* Idle decoration */}
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div
            className="float absolute"
            style={{ left: "58%", top: "-2%", width: "34%", ["--r" as string]: "6deg", ["--amp" as string]: "12px", ["--dur" as string]: "9s" }}
          >
            <Art asset="ribbon" alt="" sizes="(min-width:1024px) 200px, 34vw" priority className="h-auto w-full" />
          </div>
          {IDLE_DECOR.map((d) => (
            <div
              key={d.name}
              className={`absolute ${d.twinkle ? "twinkle" : "float"}`}
              style={{
                left: `${d.left}%`,
                top: `${d.top}%`,
                width: `${d.size}%`,
                ["--delay" as string]: d.delay,
                ["--amp" as string]: "8px",
              }}
            >
              <Sprite name={d.name} sizes="64px" className="h-auto w-full" />
            </div>
          ))}
        </div>

        {/* The gift, as a real button */}
        <button
          type="button"
          onClick={unwrap}
          aria-label={opened ? "The gift is open" : "Tap to unwrap the gift"}
          className="group absolute z-10 block cursor-pointer rounded-[2rem] focus-visible:outline-offset-8"
          style={{ left: `${FRAME.left}%`, top: `${FRAME.top}%`, width: `${FRAME.size}%`, height: `${FRAME.size}%` }}
        >
          <span
            className={`float block h-full w-full ${wobble ? "wobble" : ""}`}
            onAnimationEnd={(e) => {
              if (e.animationName === "wobble") setWobble(false);
            }}
            style={{ ["--amp" as string]: "7px", ["--dur" as string]: "8s", ["--rot" as string]: "0.6deg" }}
          >
            <motion.span
              className="relative block h-full w-full transition-transform duration-500 [transition-timing-function:var(--ease-bounce)] group-hover:-translate-y-1.5 group-active:scale-[0.97]"
              animate={
                phase === "bounce"
                  ? { scaleY: [1, 0.92, 1.05, 1], scaleX: [1, 1.04, 0.98, 1], y: [0, 4, -10, 0] }
                  : { scaleY: 1, scaleX: 1, y: 0 }
              }
              transition={{ duration: 0.42, ease: "easeOut" }}
              style={{ transformOrigin: "50% 100%" }}
            >
              {/* Champagne light from inside the box */}
              <motion.span
                aria-hidden
                className="pointer-events-none absolute block rounded-full"
                style={{
                  left: "6%",
                  top: "6%",
                  width: "88%",
                  height: "60%",
                  background:
                    "radial-gradient(closest-side, rgba(255,236,190,0.98), rgba(226,188,118,0.55) 45%, rgba(226,188,118,0) 75%)",
                  filter: "blur(6px)",
                }}
                initial={{ opacity: 0, scale: 0.3 }}
                animate={lifted ? { opacity: opened ? 0.55 : 1, scale: opened ? 1.25 : 1 } : { opacity: 0, scale: 0.3 }}
                transition={{ duration: 0.9, ease: "easeOut" }}
              />

              {/* Closed artwork (Asset 01) */}
              <span
                className="absolute inset-0 block transition-opacity duration-150"
                style={{ opacity: phase === "idle" || phase === "bounce" ? 1 : 0 }}
              >
                <Art asset="giftBoxClosed" alt="" sizes="(min-width:1024px) 440px, 76vw" priority className="h-auto w-full drop-shadow-[0_26px_28px_rgba(107,54,87,0.28)]" />
              </span>

              {armed && (
                <>
                  {/* Isolated base (Asset 19) */}
                  <span className="absolute inset-0 block" style={{ opacity: composite ? 1 : 0 }}>
                    <Art asset="giftBoxBase" alt="" sizes="(min-width:1024px) 440px, 76vw" className="h-auto w-full" />
                  </span>
                  {/* Opened artwork (Asset 02), registered onto the base */}
                  <motion.span
                    className="absolute block"
                    style={{ left: `${OPEN.left}%`, top: `${OPEN.top}%`, width: `${OPEN.size}%` }}
                    initial={false}
                    animate={{ opacity: opened ? 1 : 0 }}
                    transition={{ duration: reduced ? 0.15 : 0.16, ease: "easeOut" }}
                  >
                    <Art asset="giftBoxOpen" alt="" sizes="(min-width:1024px) 520px, 90vw" className="h-auto w-full drop-shadow-[0_26px_28px_rgba(107,54,87,0.25)]" />
                  </motion.span>
                  {/* Lid with satin bow (Asset 20): rises and rotates, bow travels with it */}
                  <motion.span
                    className="absolute block"
                    style={{
                      left: `${LID.left}%`,
                      top: `${LID.top}%`,
                      width: `${LID.size}%`,
                      transformOrigin: "20% 85%",
                    }}
                    initial={false}
                    animate={
                      phase === "lift"
                        ? { y: "-34%", x: "-5%", rotate: -9, opacity: 1 }
                        : phase === "open"
                          ? { y: "-46%", x: "-7%", rotate: -11, opacity: 0 }
                          : { y: 0, x: 0, rotate: 0, opacity: 0 }
                    }
                    transition={
                      phase === "lift"
                        ? { type: "spring", stiffness: 90, damping: 13, mass: 0.9 }
                        : { duration: phase === "open" ? 0.16 : 0.01, ease: "easeOut" }
                    }
                  >
                    <Art asset="giftBoxLid" alt="" sizes="(min-width:1024px) 440px, 76vw" className="h-auto w-full" />
                  </motion.span>
                </>
              )}
            </motion.span>
          </span>
        </button>

        {/* Celebration elements emerge from the box */}
        {armed && (
          <div aria-hidden className="pointer-events-none absolute inset-0 z-20">
            {EMERGE.map((e) => {
              const dx = ((ORIGIN.x - e.left) / e.size) * 100; // multiples of own width, as %
              const dy = ((ORIGIN.y - e.top) / e.size) * 100;
              return (
                <motion.div
                  key={e.name}
                  className="absolute"
                  style={{ left: `${e.left}%`, top: `${e.top}%`, width: `${e.size}%` }}
                  initial={false}
                  animate={
                    opened
                      ? { x: 0, y: 0, scale: 1, opacity: 1, rotate: e.rot }
                      : { x: `${dx}%`, y: `${dy}%`, scale: 0.2, opacity: 0, rotate: 0 }
                  }
                  transition={
                    opened
                      ? reduced
                        ? { duration: 0.2 }
                        : { type: "spring", stiffness: 70, damping: 10, delay: e.delay }
                      : { duration: 0.2 }
                  }
                >
                  <div className="float" style={{ ["--amp" as string]: "9px", ["--delay" as string]: `${e.delay * 6}s`, ["--dur" as string]: "6.5s" }}>
                    <Sprite name={e.name} sizes="80px" className="h-auto w-full" />
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}

        {/* Bunny mascot */}
        <motion.div
          aria-hidden
          className="pointer-events-none absolute z-20"
          style={{ left: "63%", top: "58%", width: "38%", transformOrigin: "50% 100%" }}
          animate={opened && !reduced ? { y: [0, -18, 0, -8, 0], rotate: [0, -3, 2, 0, 0] } : { y: 0, rotate: 0 }}
          transition={{ duration: 0.9, delay: 0.2, ease: "easeOut" }}
        >
          <div className="sway" style={{ ["--r" as string]: "0deg", ["--dur" as string]: "7s", transformOrigin: "50% 100%" }}>
            <Art asset="bunny" alt="" priority sizes="(min-width:1024px) 220px, 38vw" className="h-auto w-full drop-shadow-[0_18px_16px_rgba(107,54,87,0.25)]" />
          </div>
        </motion.div>

        {/* Visible instruction */}
        <div
          aria-hidden
          className="pointer-events-none absolute left-[4%] top-[95%] z-20 flex w-[76%] justify-center"
          style={{ opacity: phase === "idle" ? 1 : 0, transition: "opacity .3s" }}
        >
          <span className="hint-bob inline-flex items-center gap-2 rounded-full border border-plum/15 bg-ivory/90 px-4 py-1.5 text-[0.8rem] font-medium tracking-wide text-plum shadow-soft">
            <span className="h-1.5 w-1.5 rounded-full bg-peach" />
            Tap to unwrap
          </span>
        </div>
      </div>

      {/* Reveal message (space is reserved so layout never shifts) */}
      <div className="mt-8 min-h-[5.75rem] text-center sm:mt-6" role="status" aria-live="polite">
        <div
          className="transition-all duration-700 [transition-timing-function:var(--ease-soft)]"
          style={{ opacity: showMessage ? 1 : 0, transform: showMessage ? "none" : "translateY(10px)", visibility: showMessage ? "visible" : "hidden" }}
        >
          <p className="font-heading text-xl italic text-plum sm:text-2xl">Every great surprise starts with a little tap.</p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <Link href="/#collection" className="btn btn-primary !min-h-11 !px-5 !py-2 text-sm">
              Step into the collection
            </Link>
            <button type="button" onClick={replay} className="btn btn-ghost !min-h-11 !px-4 !py-2 text-sm">
              <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 10a6 6 0 1 0 2-4.5" />
                <path d="M4 3.5v3h3" />
              </svg>
              Replay
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
