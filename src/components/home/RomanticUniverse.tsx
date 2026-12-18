"use client";

import Image from "next/image";
import { useState } from "react";
import { useReducedMotion } from "motion/react";
import { Art } from "@/components/ui/Art";
import { Reveal } from "@/components/ui/Reveal";
import { useInView } from "@/components/ui/hooks";
import { chime } from "@/lib/sound";
import { FilterLink } from "./FilterLink";

const MESSAGES = [
  "You make ordinary days feel like something worth keeping.",
  "Of all the places I could be, I would still choose beside you.",
  "Thank you for every quiet moment, and every loud one.",
  "Wherever the night takes us, I hope it takes us together.",
];

const LANTERNS = [
  { left: 4, top: 14, size: 17, dur: "9s", delay: "0s" },
  { left: 24, top: 3, size: 12, dur: "11s", delay: "-3s" },
  { left: 30, top: 30, size: 15, dur: "10s", delay: "-6s" },
  { left: 9, top: 50, size: 11, dur: "12s", delay: "-2s" },
];

const STARS = [
  [6, 8, 0], [14, 26, 1.4], [22, 12, 2.2], [33, 6, 0.6], [41, 18, 1.8], [52, 9, 2.6], [63, 4, 0.9],
  [71, 15, 1.5], [82, 7, 2.1], [91, 19, 0.3], [95, 34, 1.1], [4, 44, 2.4], [47, 36, 0.2], [60, 28, 1.7],
] as const;

export function RomanticUniverse() {
  const [ref, inView] = useInView<HTMLElement>({ threshold: 0.05 });
  const [lit, setLit] = useState<number[]>([]);
  const [active, setActive] = useState<number | null>(null);
  const [gone, setGone] = useState<number[]>([]);
  const reduced = useReducedMotion();
  const allGone = gone.length === LANTERNS.length;

  const light = (i: number) => {
    if (gone.includes(i)) return;
    if (lit.includes(i)) {
      setGone((g) => [...g, i]);
      chime([880, 1175]);
      return;
    }
    setLit((l) => [...l, i]);
    chime([659]);
    setActive(i);
  };
  const reset = () => { setLit([]); setGone([]); setActive(null); };
  const lightNext = () => {
    const i = LANTERNS.findIndex((_, idx) => !lit.includes(idx));
    if (i !== -1) return light(i);
    const j = LANTERNS.findIndex((_, idx) => !gone.includes(idx));
    if (j !== -1) light(j);
  };

  return (
    <section
      id="romantic"
      ref={ref}
      data-paused={inView ? "false" : "true"}
      aria-labelledby="romantic-title"
      className="on-dark relative overflow-hidden bg-midnight text-ivory"
    >
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-10 h-28 bg-gradient-to-b from-[#fbeee6] to-transparent" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-28 bg-gradient-to-t from-[#f9e9ee] to-transparent" />
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -left-1/4 top-0 h-[70%] w-[90%] rounded-full bg-plum/40 blur-[120px]" />
        {STARS.map(([l, t, d], i) => (
          <span
            key={i}
            className="twinkle absolute block h-[3px] w-[3px] rounded-full bg-gold"
            style={{ left: `${l}%`, top: `${t}%`, ["--delay" as string]: `${d}s`, ["--dur" as string]: `${3 + (i % 4)}s` }}
          />
        ))}
      </div>

      <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-[0.8fr_1.2fr] lg:gap-6">
        <div className="relative z-10 lg:pr-4">
          <Reveal>
            <p className="text-[0.78rem] font-medium uppercase tracking-[0.24em] text-gold">Romantic Universe</p>
            <h2 id="romantic-title" className="mt-3 text-4xl font-medium leading-[1.04] sm:text-5xl lg:text-[3.3rem]">
              Some feelings deserve more than a <em className="italic text-gold">message.</em>
            </h2>
            <p className="mt-5 max-w-md text-base text-ivory/80 sm:text-lg">
              Create something that reminds them how special they are.
            </p>
          </Reveal>

          <div
            className="mt-8 max-w-md rounded-[1.75rem] border border-gold/25 bg-midnight/70 p-5"
            role="status"
            aria-live="polite"
          >
            <p className="text-[0.72rem] font-medium uppercase tracking-[0.18em] text-gold/80">
              {active === null ? "Tap a lantern" : `Lantern ${active + 1} of ${LANTERNS.length}`}
            </p>
            <p
              key={active ?? -1}
              className={`mt-2 min-h-[4.6rem] font-heading text-xl leading-snug sm:text-[1.45rem] ${
                active === null ? "text-ivory/60" : "text-ivory"
              }`}
              style={active === null ? undefined : { animation: "pop-in .6s var(--ease-soft) both" }}
            >
              {active === null ? "Light one to read what it carries." : MESSAGES[active]}
            </p>
            {lit.length > 0 && <p className="mt-2 text-xs text-ivory/60">Tap a lit lantern again to let it go.</p>}
          </div>
          {gone.length > 0 && (
            <ul className="mt-4 max-w-md space-y-2" aria-label="Messages released into the sky">
              {gone.map((g) => <li key={g} className="note-in rounded-xl border border-gold/20 px-4 py-2 text-sm text-ivory/80">{MESSAGES[g]}</li>)}
            </ul>
          )}
          {allGone && (
            <svg viewBox="0 0 300 90" className="mt-5 w-full max-w-xs" role="img" aria-label="A small constellation has formed from your released lanterns">
              <polyline points="20,60 90,25 160,55 230,20 280,50" fill="none" stroke="#E2BC76" strokeWidth="1.2" strokeDasharray="400" strokeDashoffset={reduced ? 0 : 400} style={{ animation: reduced ? undefined : "dash-draw 2.4s ease-out both" }} />
              {[[20,60],[90,25],[160,55],[230,20],[280,50]].map(([x,y],k)=><circle key={k} cx={x} cy={y} r="3.5" fill="#E2BC76" />)}
            </svg>
          )}

          <div className="mt-7 flex flex-wrap gap-3">
            <FilterLink occasion="love" className="btn btn-gold">
              Explore Romantic Gifts
            </FilterLink>
            <button type="button" onClick={lightNext} className="btn btn-light">
              {lit.length < LANTERNS.length ? "Light a lantern" : allGone ? "Nothing left to release" : "Release a lantern"}
            </button>
            {(lit.length > 0) && <button type="button" onClick={reset} className="min-h-12 px-3 text-sm text-ivory/80 underline underline-offset-4">Replay</button>}
          </div>
        </div>

        <div className="relative lg:-ml-24">
          <div className="relative mx-auto aspect-[4/3] w-full max-w-3xl lg:max-w-none">
            <div
              className="parallax-y absolute inset-0 overflow-hidden [--px:18px] [mask-image:radial-gradient(ellipse_72%_72%_at_55%_50%,#000_55%,transparent_100%)] [-webkit-mask-image:radial-gradient(ellipse_72%_72%_at_55%_50%,#000_55%,transparent_100%)]"
            >
              <Image
                src="/assets/world-romantic.webp"
                alt="A moonlit lavender hillside with floating lanterns"
                fill
                sizes="(min-width:1280px) 760px, (min-width:1024px) 62vw, 92vw"
                className="object-cover"
              />
              <div aria-hidden className="absolute inset-0" style={{ background: "linear-gradient(0deg, rgba(36,29,53,0.55), rgba(36,29,53,0) 30%)" }} />
            </div>

            {LANTERNS.map((l, i) => {
              const isLit = lit.includes(i);
              return (
                <div
                  key={i}
                  className="absolute"
                  style={{ left: `${l.left}%`, top: `${l.top}%`, width: `max(48px, ${l.size}%)`, opacity: gone.includes(i) ? 0 : 1, transform: gone.includes(i) && !reduced ? "translateY(-260%)" : "none", transition: reduced ? "opacity .3s" : "transform 4.5s cubic-bezier(.3,.1,.3,1), opacity 4.5s ease-in", pointerEvents: gone.includes(i) ? "none" : "auto" }}
                >
                  <div
                    className="transition-transform duration-[2800ms] [transition-timing-function:cubic-bezier(.2,.8,.2,1)]"
                    style={{ transform: isLit ? "translateY(-22px)" : "none" }}
                  >
                    <button
                      type="button"
                      onClick={() => light(i)}
                      aria-pressed={isLit}
                      aria-label={`Lantern ${i + 1}: ${isLit ? "lit, tap to release it" : "tap to light and read its message"}`}
                      className="float group relative block w-full cursor-pointer rounded-[40%]"
                      style={{ ["--amp" as string]: "10px", ["--dur" as string]: l.dur, ["--delay" as string]: l.delay, ["--rot" as string]: "1.5deg" }}
                    >
                      <span
                        aria-hidden
                        className="absolute left-1/2 top-1/2 block aspect-square w-[240%] -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity duration-1000"
                        style={{
                          background: "radial-gradient(closest-side, rgba(255,214,140,0.65), rgba(255,184,120,0.18) 55%, transparent 75%)",
                          opacity: isLit ? 1 : 0,
                        }}
                      />
                      <span
                        className="relative block transition-[filter,transform] duration-1000 group-active:scale-95"
                        style={{
                          filter: isLit
                            ? "brightness(1.18) saturate(1.25) drop-shadow(0 0 18px rgba(255,200,120,0.9))"
                            : "brightness(0.62) saturate(0.8)",
                        }}
                      >
                        <Art asset="lantern" alt="" sizes="(min-width:1024px) 140px, 20vw" className="h-auto w-full" />
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
