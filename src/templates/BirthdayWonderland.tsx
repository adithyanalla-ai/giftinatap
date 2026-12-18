"use client";

import { useState } from "react";
import { Art, Sprite } from "@/components/ui/Art";
import { Reveal } from "@/components/ui/Reveal";
import { formatLongDate } from "@/lib/format";
import { BALLOON_SPRITES } from "@/lib/assets";
import { Confetti, PhotoFrame, accentVars, x, type TemplateProps } from "./shared";

export function BirthdayWonderland({ content: c }: TemplateProps) {
  const [open, setOpen] = useState(false);
  const [burst, setBurst] = useState(0);
  const [popped, setPopped] = useState<number[]>([]);
  const [wish, setWish] = useState("");
  const wishes = [x(c, "wish1"), x(c, "wish2"), x(c, "wish3")].filter(Boolean);
  const name = c.recipientName || "you";

  const unwrap = () => {
    setOpen(true);
    setBurst((b) => b + 1);
  };
  const pop = (i: number) => {
    setPopped((p) => [...p, i]);
    setWish(wishes.length ? wishes[i % wishes.length]! : "Happy birthday!");
    window.setTimeout(() => setPopped((p) => p.filter((v) => v !== i)), 5000);
  };

  return (
    <div className="min-h-full bg-[#fdf1f4] text-midnight" style={accentVars(c.accent)}>
      <Confetti burst={burst} />
      {/* Opening screen */}
      <section className="relative flex min-h-[100svh] flex-col items-center justify-center overflow-hidden px-6 text-center" style={{ background: "radial-gradient(70% 55% at 50% 30%, #fff 0%, #f6d9e3 60%, #dcd3f5 120%)" }}>
        {BALLOON_SPRITES.slice(0, 5).map((src, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={src} src={src} alt="" aria-hidden className="float absolute w-[14%] max-w-[90px]" style={{ left: `${[6, 78, 20, 66, 88][i]}%`, top: `${[10, 8, 62, 70, 40][i]}%`, ["--delay" as string]: `${-i}s`, ["--amp" as string]: "14px" }} />
        ))}
        <p className="hand text-3xl text-[var(--accent)]">for {name}</p>
        <h1 className="mt-2 text-[clamp(2.8rem,12vw,6rem)] font-medium leading-none">
          Happy <em className="italic text-[var(--accent)]">Birthday</em>
          {x(c, "age") && <span className="mt-2 block text-[0.5em] text-charcoal/60">number {x(c, "age")}</span>}
        </h1>
        <button type="button" onClick={unwrap} className="group relative mt-8 w-[min(70vw,300px)]" aria-label={open ? "Gift opened, scroll to continue" : "Tap to open your gift"}>
          <Art asset={open ? "giftBoxOpen" : "giftBoxClosed"} alt="" sizes="300px" priority className="h-auto w-full drop-shadow-[0_24px_24px_rgba(107,54,87,0.3)] transition-transform duration-500 group-hover:-translate-y-1 group-active:scale-95" />
        </button>
        <p className="mt-4 text-sm font-medium text-plum">{open ? "Scroll down, there is more" : "Tap the gift to open it"}</p>
      </section>

      {open && (
        <>
          <section className="px-6 py-20 text-center">
            <Reveal>
              <h2 className="text-4xl font-medium">A few wishes, <em className="italic text-[var(--accent)]">floating by</em></h2>
              <p className="mt-3 text-charcoal/70">Pop a balloon to read one.</p>
            </Reveal>
            <div className="relative mx-auto mt-8 h-72 max-w-md">
              {[0, 1, 2, 3].map((i) => (
                <button key={i} type="button" disabled={popped.includes(i)} onClick={() => pop(i)} aria-label={`Pop balloon ${i + 1}`} className="float absolute w-[22%] min-w-[56px] transition-all duration-300 disabled:scale-150 disabled:opacity-0" style={{ left: `${[2, 28, 54, 76][i]}%`, top: `${[20, 0, 30, 8][i]}%`, ["--delay" as string]: `${-i * 1.3}s`, ["--amp" as string]: "12px" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={BALLOON_SPRITES[i]} alt="" className="h-auto w-full" />
                </button>
              ))}
            </div>
            <p role="status" className="mx-auto min-h-[4rem] max-w-md font-heading text-2xl italic text-[var(--accent)]">{wish || "…"}</p>
          </section>

          {c.photos.length > 0 && (
            <section className="bg-white/60 px-6 py-20">
              <h2 className="text-center text-4xl font-medium">Memory <em className="italic text-[var(--accent)]">gallery</em></h2>
              <div className="mx-auto mt-10 grid max-w-3xl grid-cols-2 gap-5">
                {c.photos.map((p, i) => (
                  <Reveal key={p.id} delay={i * 80}>
                    <figure className="bg-white p-2.5 pb-4 shadow-soft" style={{ transform: `rotate(${[-2.5, 2, 1.5, -2][i % 4]}deg)` }}>
                      <div className="aspect-square overflow-hidden"><PhotoFrame slot={p} /></div>
                      <figcaption className="hand mt-2 text-lg leading-tight text-plum">{p.caption}</figcaption>
                    </figure>
                  </Reveal>
                ))}
              </div>
            </section>
          )}

          <section className="px-6 py-24 text-center">
            <Reveal>
              <Sprite name="el-heart-pink" sizes="64px" className="mx-auto h-auto w-12" />
              <p className="mx-auto mt-6 max-w-xl font-heading text-2xl leading-relaxed sm:text-3xl">{c.message}</p>
              <p className="hand mt-6 text-3xl text-[var(--accent)]">with love, {c.senderName || "someone who adores you"}</p>
              {c.eventDate && <p className="mt-6 text-sm text-charcoal/60">{formatLongDate(c.eventDate)}</p>}
              <div className="mx-auto mt-8 w-40"><Art asset="occasionBirthday" alt="" sizes="160px" className="h-auto w-full" /></div>
            </Reveal>
          </section>
        </>
      )}
    </div>
  );
}
