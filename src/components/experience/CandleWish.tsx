"use client";

import Image from "next/image";
import { sfx } from "@/lib/sound";
import { useEffect, useRef, useState } from "react";
import { Burst } from "./Burst";
import { usePrefersReducedMotion } from "@/components/ui/hooks";

/**
 * Candle positions as % of the cake image (996x1125). `x`,`y` is where each candle's
 * BASE touches the top tier's frosting ellipse (measured from the real asset);
 * `s` is a perspective scale so candles at the back are slightly smaller.
 */
const CANDLES = [
  { x: 33, y: 11.5, s: 0.9 },
  { x: 42.5, y: 14.2, s: 0.96 },
  { x: 52, y: 15.2, s: 1 },
  { x: 61.5, y: 14.2, s: 0.96 },
  { x: 71, y: 11.5, s: 0.9 },
];
const CANDLE_H = 21; // % of cake height
const CANDLE_ASPECT = 83 / 905;
const CAKE_ASPECT = 996 / 1125;

type Phase = "lit" | "out";

interface Props {
  /** Called when the wish is made; lets the parent dim ambient lighting etc. */
  onChange?: (phase: Phase) => void;
  message?: string;
  /** True when the surrounding scene is dimmed, so text switches to light ink. */
  dark?: boolean;
}

export function CandleWish({ onChange, dark = false, message = "Wish made. May every part of it come true." }: Props) {
  const reduced = usePrefersReducedMotion();
  const [phase, setPhase] = useState<Phase>("lit");
  const [burstKey, setBurstKey] = useState(0);
  const t = useRef<number>(0);
  useEffect(() => () => window.clearTimeout(t.current), []);

  const wish = () => {
    if (phase === "out") return;
    setPhase("out");
    onChange?.("out");
    setBurstKey((k) => k + 1);
    sfx("blow"); window.setTimeout(() => sfx("yes"), 450);
  };
  const relight = () => {
    sfx("candle");
    setPhase("lit");
    onChange?.("lit");
  };
  const lit = phase === "lit";

  return (
    <div className="relative flex flex-col items-center">
      {/* warm ambient light that dims when the wish is made */}
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-[6%] h-[70%] w-[130%] -translate-x-1/2 rounded-full transition-opacity duration-[1200ms]"
        style={{ background: "radial-gradient(closest-side, rgba(255,214,150,0.55), rgba(255,184,160,0) 72%)", opacity: lit ? 1 : 0.0 }}
      />
      <div className="relative w-[min(74vw,340px)]" style={{ aspectRatio: String(CAKE_ASPECT) }}>
        <Image src="/assets/v2/cake-640.webp" alt="A two-tier pastel birthday cake on a porcelain stand" width={640} height={723} sizes="340px" className="relative z-0 h-full w-full object-contain drop-shadow-[0_26px_26px_rgba(107,54,87,0.28)]" priority={false} />
        {CANDLES.map((c, i) => {
          const h = CANDLE_H * c.s;
          return (
            <div key={i} className="absolute z-10" style={{ left: `${c.x}%`, top: `${c.y}%`, height: `${h}%`, aspectRatio: String(CANDLE_ASPECT), transform: "translate(-50%, -100%)" }}>
              <Image src="/assets/v2/candle.webp" alt="" width={83} height={905} sizes="20px" className="h-full w-full object-fill" aria-hidden />
              {/* flame: separate from the candle so it can flicker and go out on its own */}
              <span aria-hidden className="absolute left-1/2 top-0" style={{ transform: "translate(-50%, -100%)" }}>
                <span className="relative block" style={{ width: "0.9em", height: "1.5em", fontSize: `${Math.max(8, 13 * c.s)}px` }}>
                  {lit && <span className="flame-glow absolute left-1/2 top-[45%] h-[4.2em] w-[4.2em] rounded-full" style={{ background: "radial-gradient(closest-side, rgba(255,200,110,0.65), rgba(255,170,90,0) 70%)", transform: "translate(-50%,-50%)", animationDelay: `${-i * 0.5}s` }} />}
                  <span
                    className={`flame absolute inset-0 block ${lit ? "" : "is-out"}`}
                    style={{
                      ["--fd" as string]: `${1.6 + (i % 3) * 0.35}s`,
                      ["--fdelay" as string]: `${-i * 0.37}s`,
                      borderRadius: "50% 50% 50% 50% / 62% 62% 38% 38%",
                      background: "radial-gradient(ellipse at 50% 78%, #fff6cf 0%, #ffd36e 34%, #ff9d4a 68%, rgba(255,120,60,0) 100%)",
                      boxShadow: "0 0 8px 2px rgba(255,190,100,0.55)",
                      clipPath: "polygon(50% 0%, 88% 55%, 80% 90%, 50% 100%, 20% 90%, 12% 55%)",
                      display: lit || !reduced ? "block" : "none",
                    }}
                  />
                  {!lit && !reduced && (
                    <span key={burstKey} className="smoke absolute left-1/2 top-0 h-[1.6em] w-[1.6em] rounded-full" style={{ ["--sdelay" as string]: `${i * 0.06}s`, ["--sx" as string]: `${(i - 2) * 5}px`, background: "radial-gradient(closest-side, rgba(120,100,120,0.45), rgba(120,100,120,0))" }} />
                  )}
                </span>
              </span>
            </div>
          );
        })}
        {!lit && !reduced && <Burst key={burstKey} count={22} spread={130} className="left-1/2 top-[12%]" />}
      </div>

      <div className="mt-6 flex min-h-[7rem] flex-col items-center text-center" role="status" aria-live="polite">
        {lit ? (
          <>
            <button type="button" onClick={wish} className="btn btn-primary">Make a Wish</button>
            <p className="mt-3 text-sm text-charcoal/80">No blowing needed. Just tap.</p>
          </>
        ) : (
          <>
            <p key={burstKey} className={`note-in max-w-xs font-heading text-xl italic transition-colors duration-1000 ${dark ? "text-ivory" : "text-plum"}`}>{message}</p>
            <button type="button" onClick={relight} className={`btn mt-3 !min-h-11 !px-5 !py-2 text-sm ${dark ? "btn-light" : "btn-ghost"}`}>Relight the candles</button>
          </>
        )}
      </div>
    </div>
  );
}
