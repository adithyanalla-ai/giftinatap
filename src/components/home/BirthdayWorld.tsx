"use client";

import { ScrollScene } from "@/components/scroll";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Sprite } from "@/components/ui/Art";
import { Reveal } from "@/components/ui/Reveal";
import { Burst } from "@/components/experience/Burst";
import { CandleWish } from "@/components/experience/CandleWish";
import { useInView, usePrefersReducedMotion } from "@/components/ui/hooks";

const WISHES = [
  "May this year be your brightest one yet.",
  "Here's to cake before dinner.",
  "A little magic, every single day.",
  "May your wishes arrive early and stay late.",
  "Laughter, loud and often.",
  "Another year of becoming even more you.",
];

interface Balloon {
  sprite: string;
  left: number;
  top: number;
  size: number;
  delay: string;
}

// Placed around the cake, never over it.
const BALLOONS: Balloon[] = [
  { sprite: "balloon-pink", left: 1, top: 14, size: 15, delay: "0s" },
  { sprite: "balloon-lavender", left: 14, top: -2, size: 13, delay: "-2s" },
  { sprite: "balloon-peach", left: 80, top: 26, size: 14, delay: "-4s" },
  { sprite: "balloon-lavender-heart", left: 88, top: 2, size: 13, delay: "-1s" },
  { sprite: "balloon-ivory", left: 4, top: 52, size: 12, delay: "-3s" },
  { sprite: "balloon-pink-heart", left: 70, top: -4, size: 13, delay: "-5s" },
];

type PopState = "idle" | "popping" | "gone";

export function BirthdayWorld() {
  const reduced = usePrefersReducedMotion();
  const [wrapRef, inView] = useInView<HTMLElement>({ threshold: 0.05 });
  const [state, setState] = useState<PopState[]>(() => BALLOONS.map(() => "idle"));
  const [revealed, setRevealed] = useState<number[]>([]); // wish indexes, in discovery order
  const [latest, setLatest] = useState<number | null>(null);
  const [bursts, setBursts] = useState<{ id: number; i: number }[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [dim, setDim] = useState(false);
  const [gift, setGift] = useState(false);
  const [finale, setFinale] = useState(0);
  const id = useRef(0);
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const pop = useCallback(
    (i: number) => {
      setState((s) => (s[i] !== "idle" ? s : s.map((v, k) => (k === i ? "popping" : v))));
      const delay = reduced ? 0 : 340;
      later(() => {
        setState((s) => s.map((v, k) => (k === i ? "gone" : v)));
        setRevealed((r) => {
          if (r.includes(i)) return r;
          const next = [...r, i];
          if (next.length === BALLOONS.length) setFinale((f) => f + 1);
          return next;
        });
        setLatest(i);
        if (!reduced) {
          const b = ++id.current;
          setBursts((x) => [...x, { id: b, i }]);
          later(() => setBursts((x) => x.filter((v) => v.id !== b)), 900);
        }
      }, delay);
    },
    [reduced],
  );

  const popNext = () => {
    const i = state.findIndex((s) => s === "idle");
    if (i !== -1) pop(i);
  };
  const replay = () => {
    setState(BALLOONS.map(() => "idle"));
    setRevealed([]);
    setLatest(null);
    setShowAll(false);
    setGift(false);
  };
  const done = revealed.length === BALLOONS.length;

  return (
    <section
      id="birthday"
      ref={wrapRef}
      data-paused={inView ? "false" : "true"}
      aria-labelledby="birthday-title"
      className="relative isolate overflow-hidden px-5 pb-16 pt-16 sm:px-8 sm:pb-24 sm:pt-24"
      style={{ background: "linear-gradient(180deg, #fff8f0 0%, #fbe9ee 30%, #ece4f8 100%)" }}
    >
      {/* Birthday Wonderland artwork as soft bokeh atmosphere (blurred + masked: no rectangle, no ghost cake) */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 opacity-60"
        style={{ WebkitMaskImage: "radial-gradient(75% 70% at 65% 45%, #000 20%, transparent 78%)", maskImage: "radial-gradient(75% 70% at 65% 45%, #000 20%, transparent 78%)" }}
      >
        <Image src="/assets/world-birthday-640.webp" alt="" fill sizes="100vw" className="object-cover blur-2xl" />
      </div>
      {/* ambient dimming for the wish moment */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-midnight transition-opacity duration-[1400ms]" style={{ opacity: dim ? 0.38 : 0 }} />

      <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-8">
        <div className="order-2 lg:order-1">
          <Reveal>
            <p className={`text-[0.78rem] font-medium uppercase tracking-[0.22em] transition-colors duration-1000 ${dim ? "text-ivory/80" : "text-plum/75"}`}>Birthday Wonderland</p>
            <h2 id="birthday-title" className={`mt-3 text-4xl font-medium leading-[1.04] transition-colors duration-1000 sm:text-5xl lg:text-[3.3rem] ${dim ? "text-ivory" : "text-midnight"}`}>
              Make their birthday <em className={`italic ${dim ? "text-gold" : "text-plum"}`}>impossible to forget.</em>
            </h2>
            <p className={`mt-5 max-w-md text-base transition-colors duration-1000 sm:text-lg ${dim ? "text-ivory/80" : "text-charcoal/75"}`}>
              Make a wish on the cake, pop a balloon for a message, and find the little gift tucked in the corner.
            </p>
          </Reveal>

          <div className="mt-7 max-w-md rounded-[1.75rem] border border-plum/10 bg-ivory/85 p-5 shadow-soft" role="status" aria-live="polite">
            <p className="text-[0.72rem] font-medium uppercase tracking-[0.18em] text-plum/85">
              Balloon wishes · {revealed.length} of {BALLOONS.length}
            </p>
            <p key={latest ?? -1} className={`mt-2 min-h-[3.4rem] font-heading text-xl leading-snug sm:text-[1.4rem] ${latest === null ? "text-charcoal/75" : "text-plum"}`} style={latest === null || reduced ? undefined : { animation: "pop-in .5s var(--ease-bounce) both" }}>
              {latest === null ? "Tap any balloon to reveal a little wish." : WISHES[latest]}
            </p>
          </div>

          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/preview/birthday-wonderland" className="btn btn-primary">Experience a Birthday Surprise</Link>
            <button type="button" onClick={popNext} disabled={done} className="btn btn-ghost disabled:opacity-45">Reveal a wish</button>
          </div>
        </div>

        {/* The scene: cake, candles, balloons and a hidden gift share one stage */}
        <div className="order-1 lg:order-2">
          <ScrollScene className="cam-soft relative mx-auto flex min-h-[520px] max-w-3xl items-center justify-center pb-2 pt-10 sm:min-h-[600px]">
            <CandleWish dark={dim} onChange={(p) => setDim(p === "out")} />

            {BALLOONS.map((b, i) => {
              const st = state[i]!;
              if (st === "gone") return null;
              return (
                <div key={b.sprite} className="absolute" style={{ left: `${b.left}%`, top: `${b.top}%`, width: `max(54px, ${b.size}%)` }}>
                  <button
                    type="button"
                    onClick={() => pop(i)}
                    disabled={st !== "idle"}
                    aria-label={`Pop balloon ${i + 1} to reveal a birthday wish`}
                    className={`float group block w-full cursor-pointer rounded-full ${st === "popping" ? "balloon-pop" : ""}`}
                    style={{ ["--amp" as string]: "12px", ["--dur" as string]: `${6 + (i % 3)}s`, ["--delay" as string]: b.delay, ["--rot" as string]: "3deg" }}
                  >
                    <span className="block transition-transform duration-300 [transition-timing-function:var(--ease-bounce)] group-hover:scale-110 group-active:scale-90 group-active:[transform:scale(1.12,0.9)]">
                      <Sprite name={b.sprite} className="h-auto w-full drop-shadow-[0_10px_10px_rgba(107,54,87,0.2)]" sizes="110px" />
                    </span>
                  </button>
                  {bursts.filter((x) => x.i === i).map((x) => (
                    <Burst key={x.id} count={14} spread={56} className="left-1/2 top-[35%]" />
                  ))}
                </div>
              );
            })}

            {/* Hidden gift */}
            <div className="absolute bottom-2 right-[4%] w-[17%] min-w-[64px] max-w-[110px]">
              <button type="button" onClick={() => setGift((g) => !g)} aria-expanded={gift} aria-label={gift ? "Close the hidden gift" : "Open the hidden gift"} className="group block w-full">
                <span className="block transition-transform duration-500 [transition-timing-function:var(--ease-bounce)] group-hover:-translate-y-1 group-hover:rotate-3 group-active:scale-90" style={gift ? { transform: "translateY(-6px) rotate(-6deg) scale(1.08)" } : undefined}>
                  <Image src="/assets/gift-box-closed-320.webp" alt="" width={320} height={320} sizes="110px" className="h-auto w-full drop-shadow-[0_12px_10px_rgba(107,54,87,0.25)]" />
                </span>
              </button>
              {gift && (
                <p className="note-in absolute bottom-full right-0 mb-3 w-56 rounded-2xl border border-gold/50 bg-ivory p-4 text-center font-heading text-[1.05rem] italic leading-snug text-plum shadow-soft" role="status">
                  You found it. Someone is very glad you were born.
                </p>
              )}
            </div>
          </ScrollScene>
        </div>
      </div>

      {/* Persistent wishes: balloons disappear, the wishes stay readable */}
      <div className="mx-auto mt-6 max-w-7xl">
        {revealed.length > 0 && (
          <ul className="flex flex-wrap justify-center gap-3" aria-label="Wishes you have found">
            {revealed.map((w, k) => (
              <li key={w} className="note-in max-w-[16rem] rounded-xl border border-plum/10 bg-ivory px-4 py-3 text-sm leading-snug text-plum shadow-soft" style={{ ["--r" as string]: `${[-1.5, 1.2, -0.8, 1.6, -1.1, 0.9][k % 6]}deg`, animationDelay: "0ms" }}>
                <span className="hand block text-lg text-gold-deep">wish {k + 1}</span>
                {WISHES[w]}
              </li>
            ))}
          </ul>
        )}
        {done && (
          <div className="relative mt-8 text-center" role="status" aria-live="polite" key={finale}>
            {!reduced && <Burst count={26} spread={150} className="left-1/2 top-0" />}
            <p className="note-in font-heading text-2xl italic text-plum sm:text-3xl">Every wish found. Now that is a celebration.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <button type="button" onClick={replay} className="btn btn-ghost !min-h-11 !px-5 !py-2 text-sm">Replay the balloons</button>
              <button type="button" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll} className="btn btn-primary !min-h-11 !px-5 !py-2 text-sm">
                {showAll ? "Hide wishes" : "View All Wishes"}
              </button>
            </div>
            {showAll && (
              <ol className="mx-auto mt-5 max-w-xl list-decimal space-y-1 pl-6 text-left text-charcoal/80">
                {WISHES.map((w) => <li key={w}>{w}</li>)}
              </ol>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
