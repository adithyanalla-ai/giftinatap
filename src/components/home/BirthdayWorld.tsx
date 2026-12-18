"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Sprite } from "@/components/ui/Art";
import { Reveal } from "@/components/ui/Reveal";
import { useInView, usePrefersReducedMotion } from "@/components/ui/hooks";

const WISHES = [
  "May this year be your brightest one yet.",
  "Here's to cake before dinner.",
  "A little magic, every single day.",
  "May your wishes arrive early and stay late.",
  "Laughter, loud and often.",
  "Another year of becoming even more you.",
  "May the people you love be close all year.",
  "Today, you are the whole celebration.",
];

interface Balloon {
  sprite: string;
  left: number;
  top: number;
  size: number;
  delay: string;
}

const BALLOONS: Balloon[] = [
  { sprite: "balloon-pink", left: 3, top: 20, size: 11, delay: "0s" },
  { sprite: "balloon-lavender", left: 17, top: 3, size: 10, delay: "-2s" },
  { sprite: "balloon-peach", left: 80, top: 30, size: 10, delay: "-4s" },
  { sprite: "balloon-lavender-heart", left: 91, top: 8, size: 10, delay: "-1s" },
  { sprite: "balloon-ivory", left: 5, top: 55, size: 9, delay: "-3s" },
  { sprite: "balloon-pink-heart", left: 66, top: 4, size: 10, delay: "-5s" },
];

const CONFETTI = ["#FFB8A0", "#DCD3F5", "#F6D9E3", "#E2BC76", "#6B3657", "#FFF8F0"];

export function BirthdayWorld() {
  const reduced = usePrefersReducedMotion();
  const [wrapRef, inView] = useInView<HTMLElement>({ threshold: 0.05 });
  const [popped, setPopped] = useState<number[]>([]);
  const [bursts, setBursts] = useState<{ id: number; i: number }[]>([]);
  const [wishIdx, setWishIdx] = useState<number | null>(null);
  const [found, setFound] = useState(0);
  const burstId = useRef(0);
  const nextWish = useRef(0);
  const timers = useRef<number[]>([]);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const pop = useCallback(
    (i: number) => {
      setPopped((p) => (p.includes(i) ? p : [...p, i]));
      const id = ++burstId.current;
      if (!reduced) {
        setBursts((b) => [...b, { id, i }]);
        timers.current.push(window.setTimeout(() => setBursts((b) => b.filter((x) => x.id !== id)), 900));
      }
      // Some balloons carry a wish, the rest are pure celebration.
      const w = nextWish.current++ % WISHES.length;
      setWishIdx(w);
      setFound((n) => Math.min(WISHES.length, n + 1));
      timers.current.push(window.setTimeout(() => setPopped((p) => p.filter((x) => x !== i)), 6500));
    },
    [reduced],
  );

  const popNext = () => {
    const i = BALLOONS.findIndex((_, idx) => !popped.includes(idx));
    pop(i === -1 ? 0 : i);
  };

  return (
    <section
      id="birthday"
      ref={wrapRef}
      data-paused={inView ? "false" : "true"}
      aria-labelledby="birthday-title"
      className="relative overflow-hidden px-5 py-20 sm:px-8 sm:py-28"
      style={{ background: "linear-gradient(180deg, #fff8f0 0%, #fbe9ee 38%, #ece4f8 100%)" }}
    >
      <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[0.82fr_1.18fr] lg:gap-14">
        <div className="order-2 lg:order-1">
          <Reveal>
            <p className="text-[0.78rem] font-medium uppercase tracking-[0.22em] text-plum/75">Birthday Wonderland</p>
            <h2 id="birthday-title" className="mt-3 text-4xl font-medium leading-[1.04] text-midnight sm:text-5xl lg:text-[3.3rem]">
              Make their birthday <em className="italic text-plum">impossible to forget.</em>
            </h2>
            <p className="mt-5 max-w-md text-base text-charcoal/75 sm:text-lg">
              Pop a balloon and see what a birthday website can whisper.
            </p>
          </Reveal>

          <div className="mt-7 max-w-md rounded-[1.75rem] border border-plum/10 bg-ivory/80 p-5 shadow-soft" role="status" aria-live="polite">
            <p className="text-[0.72rem] font-medium uppercase tracking-[0.18em] text-plum/60">
              Wishes found · {found} of {WISHES.length}
            </p>
            <p
              key={wishIdx ?? -1}
              className={`mt-2 min-h-[3.4rem] font-heading text-xl leading-snug sm:text-[1.4rem] ${
                wishIdx === null ? "text-charcoal/55" : "text-plum"
              }`}
              style={wishIdx === null || reduced ? undefined : { animation: "pop-in .5s var(--ease-bounce) both" }}
            >
              {wishIdx === null ? "Tap any balloon to reveal a little wish." : WISHES[wishIdx]}
            </p>
          </div>

          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/preview/birthday-wonderland" className="btn btn-primary">
              Experience a Birthday Surprise
            </Link>
            <button type="button" onClick={popNext} className="btn btn-ghost">
              Reveal a wish
            </button>
          </div>
        </div>

        <div className="order-1 lg:order-2">
          <div className="relative mx-auto aspect-[4/3] w-full max-w-3xl overflow-hidden rounded-[2.25rem] shadow-object lg:rounded-[3rem]">
            <Image
              src="/assets/world-birthday.webp"
              alt="A floating pastel birthday celebration with cake, gifts and balloons"
              fill
              sizes="(min-width:1280px) 720px, (min-width:1024px) 58vw, 92vw"
              className="ken object-cover"
            />
            <div
              aria-hidden
              className="absolute inset-0"
              style={{ background: "radial-gradient(60% 50% at 75% 15%, rgba(255,184,160,0.28), transparent 70%), radial-gradient(50% 50% at 10% 90%, rgba(220,211,245,0.35), transparent 70%)" }}
            />
            {[
              { l: 30, t: 12, d: "0s" },
              { l: 52, t: 6, d: "1.1s" },
              { l: 88, t: 62, d: "2.2s" },
              { l: 14, t: 80, d: "0.6s" },
            ].map((s, i) => (
              <span key={i} aria-hidden className="twinkle pointer-events-none absolute w-[3.2%]" style={{ left: `${s.l}%`, top: `${s.t}%`, ["--delay" as string]: s.d }}>
                <Sprite name="el-sparkle" className="h-auto w-full" sizes="32px" />
              </span>
            ))}

            {BALLOONS.map((b, i) => {
              const isPopped = popped.includes(i);
              return (
                <div key={b.sprite} className="absolute" style={{ left: `${b.left}%`, top: `${b.top}%`, width: `max(46px, ${b.size}%)` }}>
                  <button
                    type="button"
                    onClick={() => pop(i)}
                    disabled={isPopped}
                    aria-label={`Pop balloon ${i + 1} to reveal a birthday wish`}
                    className="float group block w-full cursor-pointer rounded-full transition-[opacity,transform] duration-500 disabled:cursor-default"
                    style={{
                      ["--amp" as string]: "12px",
                      ["--dur" as string]: `${6 + (i % 3)}s`,
                      ["--delay" as string]: b.delay,
                      ["--rot" as string]: "3deg",
                      opacity: isPopped ? 0 : 1,
                      transform: isPopped ? "scale(1.5)" : undefined,
                    }}
                  >
                    <span className="block transition-transform duration-300 [transition-timing-function:var(--ease-bounce)] group-hover:scale-110 group-active:scale-90">
                      <Sprite name={b.sprite} className="h-auto w-full drop-shadow-[0_10px_10px_rgba(107,54,87,0.2)]" sizes="90px" />
                    </span>
                  </button>
                  {bursts
                    .filter((x) => x.i === i)
                    .map((x) => (
                      <span key={x.id} aria-hidden className="pointer-events-none absolute left-1/2 top-[30%]">
                        {Array.from({ length: 12 }).map((_, k) => {
                          const ang = (k / 12) * Math.PI * 2;
                          const dist = 46 + (k % 3) * 16;
                          return (
                            <span
                              key={k}
                              className="absolute h-2 w-2 rounded-full"
                              style={{
                                background: CONFETTI[k % CONFETTI.length],
                                ["--tx" as string]: `${Math.cos(ang) * dist}px`,
                                ["--ty" as string]: `${Math.sin(ang) * dist}px`,
                                ["--tr" as string]: `${k * 40}deg`,
                                animation: "confetti-burst .8s ease-out forwards",
                              }}
                            />
                          );
                        })}
                      </span>
                    ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
