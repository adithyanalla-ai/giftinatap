"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { Art, Sprite } from "@/components/ui/Art";
import { Reveal } from "@/components/ui/Reveal";
import { Burst } from "@/components/experience/Burst";
import { CandleWish } from "@/components/experience/CandleWish";
import { PolaroidFrame } from "@/components/experience/PolaroidFrame";
import { usePrefersReducedMotion } from "@/components/ui/hooks";
import { chime, sfx } from "@/lib/sound";
import { useScene } from "@/components/experience/useScene";
import { formatLongDate } from "@/lib/format";
import { BALLOON_SPRITES } from "@/lib/assets";
import { Confetti, accentVars, x, type TemplateProps } from "./shared";
import { Depth, ScrollScene, Unveil } from "@/components/scroll";
import { Lightbox, useLightbox, usePhotos } from "./media";

export function BirthdayWonderland({ content: c }: TemplateProps) {
  const reduced = usePrefersReducedMotion();
  const [burst, setBurst] = useState(0);
  const [dim, setDim] = useState(false);
  const dimEnd = useRef<HTMLDivElement>(null);
  // The after-the-candles dusk belongs to the wish and balloon scenes only. Once the reader scrolls past them the
  // room lights come back, so the memories and the final letter never sit in a huge empty dark area.
  useEffect(() => {
    if (!dim) return;
    const check = () => { if (dimEnd.current && dimEnd.current.getBoundingClientRect().top < window.innerHeight * 0.35) setDim(false); };
    window.addEventListener("scroll", check, { passive: true });
    check();
    return () => window.removeEventListener("scroll", check);
  }, [dim]);
  const [state, setState] = useState<Record<number, "idle" | "popping" | "gone">>({});
  const [found, setFound] = useState<number[]>([]);
  const [gift, setGift] = useState(false);
  const [run, setRun] = useState(0);
  const timers = useRef<number[]>([]);
  const lb = useLightbox();
  const photos = usePhotos(c);
  const wishes = ["wish1", "wish2", "wish3", "wish4", "wish5"].map((k) => x(c, k)).filter(Boolean);
  const list = wishes.length ? wishes : ["Happy birthday!"];
  const name = c.recipientName || "you";
  const done = found.length === list.length;
  const scene = useScene({ anticipate: 260, opening: 1900, reduced, onPhase: (p) => { if (p === "opening") { setBurst((b) => b + 1); sfx("giftOpen"); chime([523, 659, 784]); } } });
  const open = scene.phase === "opening" || scene.phase === "revealed";
  const shaking = scene.phase === "anticipating";

  const unwrap = scene.start;
  const pop = useCallback((i: number) => {
    sfx("balloonPop");
    setState((s) => (s[i] && s[i] !== "idle" ? s : { ...s, [i]: "popping" }));
    timers.current.push(window.setTimeout(() => {
      setState((s) => ({ ...s, [i]: "gone" }));
      setFound((f) => (f.includes(i) ? f : [...f, i]));
    }, reduced ? 0 : 340));
  }, [reduced]);
  const replay = () => { timers.current.forEach(clearTimeout); setState({}); setFound([]); setGift(false); setRun((r) => r + 1); };

  return (
    <div className={`min-h-[100dvh] text-midnight transition-colors duration-[1400ms] ${dim ? "on-dark" : ""}`} style={{ ...accentVars(c.accent), ...(dim ? { ["--accent" as string]: "#ffc9b3" } : {}), background: dim ? "#3b2a45" : "#fdf1f4" }}>
      <Confetti burst={burst} />

      {/* 1. Sealed gift opening: the room transforms into the celebration */}
      <ScrollScene as="section" className="relative flex min-h-[100svh] flex-col items-center justify-center overflow-hidden px-6 bar-safe text-center" style={{ background: "radial-gradient(70% 55% at 50% 30%, #fff 0%, #f6d9e3 60%, #dcd3f5 120%)" }}>
        <div aria-hidden className="absolute inset-0" style={{ background: "radial-gradient(80% 60% at 50% 62%, #ffe3c2 0%, #ffc9b0 38%, #f2b7d0 80%)", opacity: open ? 1 : 0, transition: `opacity ${reduced ? 0 : 1600}ms ease` }} />
        <div aria-hidden className="absolute left-1/2 top-[58%] h-[70vmin] w-[70vmin] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: "radial-gradient(closest-side, rgba(255,240,200,0.95), rgba(255,220,160,0) 70%)", opacity: open ? 1 : 0, transform: `translate(-50%,-50%) scale(${open ? 1.25 : 0.4})`, transition: `opacity ${reduced ? 0 : 1200}ms ease, transform ${reduced ? 0 : 1800}ms cubic-bezier(.2,.8,.2,1)` }} />
        {BALLOON_SPRITES.slice(0, 5).map((src, i) => (
          <Depth key={src} depth={[-120, -60, 90, 140, -30][i]} className="absolute w-[14%] max-w-[90px]" style={{ left: `${[6, 78, 20, 66, 88][i]}%`, top: `${[10, 8, 62, 70, 40][i]}%` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" aria-hidden className="float w-full" style={{ ["--delay" as string]: `${-i}s`, ["--amp" as string]: "14px", opacity: open ? 1 : 0.85, transition: "opacity 1s" }} />
          </Depth>
        ))}
        <p className="hand relative text-3xl text-[var(--accent)]">for {name}</p>
        <h1 className="relative mt-2 text-[clamp(2.8rem,12vw,6rem)] font-medium leading-none" style={{ opacity: open ? 1 : 0, transform: open ? "none" : "translateY(16px)", transition: `opacity ${reduced ? 0 : 800}ms ease ${open && !reduced ? 1100 : 0}ms, transform ${reduced ? 0 : 800}ms cubic-bezier(.22,.8,.28,1) ${open && !reduced ? 1100 : 0}ms` }} aria-hidden={!open}>
          Happy <em className="italic text-[var(--accent)]">Birthday</em>
          {x(c, "age") && <span className="mt-2 block text-[0.5em] text-charcoal/75">number {x(c, "age")}</span>}
        </h1>
        <button type="button" onClick={unwrap} disabled={scene.phase !== "closed"} className="group relative mt-10 w-[min(70vw,340px,40svh)] disabled:cursor-default" aria-label={open ? "Gift opened, scroll to continue" : "Tap to open your gift"}>
          <span className="relative block" style={{ animation: shaking && !reduced ? "gift-shake 260ms ease-in-out" : undefined }}>
            <Art asset="giftBoxClosed" alt="" sizes="300px" priority className="h-auto w-full drop-shadow-[0_24px_24px_rgba(107,54,87,0.3)] transition-[transform,opacity] duration-700 group-hover:-translate-y-1 group-active:scale-95" style={{ opacity: open ? 0 : 1 }} />
            <Art asset="giftBoxOpen" alt="" sizes="300px" priority className="absolute inset-0 h-auto w-full drop-shadow-[0_24px_24px_rgba(107,54,87,0.3)]" style={{ opacity: open ? 1 : 0, transform: open ? "none" : "scale(0.97)", transition: `opacity ${reduced ? 0 : 700}ms ease ${open && !reduced ? 150 : 0}ms, transform ${reduced ? 0 : 900}ms cubic-bezier(.3,1.4,.5,1)` }} />
          </span>
          {open && !reduced && <Burst key={burst} count={22} spread={170} className="left-1/2 top-[22%]" />}
        </button>
        <p className="relative mt-4 text-sm font-medium text-plum">{open ? "Scroll down, there is more" : "Tap the gift to open it"}</p>
        {!open && <button type="button" data-intro-gate onClick={scene.skip} className="relative mt-2 text-xs text-charcoal/75 underline underline-offset-4">Skip the unwrapping</button>}
      </ScrollScene>

      {open && (
        <>
          {/* 2. Cinematic message */}
          <ScrollScene as="section" className="px-6 py-14 text-center sm:py-20">
            <Reveal>
              <Sprite name="el-heart-pink" sizes="64px" className="mx-auto h-auto w-12" />
              <p className="mx-auto mt-6 max-w-xl font-heading text-2xl leading-relaxed sm:text-3xl"><Unveil text={c.message} /></p>
              <p className="hand mt-6 text-3xl text-[var(--accent)]">with love, {c.senderName || "someone who adores you"}</p>
              {c.eventDate && <p className="mt-4 text-sm text-charcoal/75">{formatLongDate(c.eventDate)}</p>}
            </Reveal>
          </ScrollScene>

          {/* 3. Cake + candles */}
          <ScrollScene as="section" className="relative overflow-hidden px-6 py-16 text-center">
            {/* foreground balloons drift past the cake at a different speed */}
            {[[2, 20, -160, 0], [88, 55, -90, 2]].map(([l, t, d, k]) => (
              <Depth key={l} depth={d} className="pointer-events-none absolute w-[16%] max-w-[110px] opacity-90" style={{ left: `${l}%`, top: `${t}%` }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={BALLOON_SPRITES[(k as number) % BALLOON_SPRITES.length]} alt="" aria-hidden className="float w-full" style={{ ["--amp" as string]: "10px" }} />
              </Depth>
            ))}
            <h2 className={`text-3xl font-medium transition-colors duration-1000 sm:text-4xl ${dim ? "text-ivory" : ""}`}>Make a <em className="italic text-[var(--accent)]">wish</em></h2>
            <div className="mt-8"><div style={{ transform: "scale(calc(0.9 + 0.1 * var(--r, 1)))" }}><CandleWish dark={dim} onChange={(p) => { setDim(p === "out"); if (p === "out") setBurst((b) => b + 1); }} message={`Wish made, ${name}. May it come true.`} /></div></div>
          </ScrollScene>

          {/* 4. Balloon wishes */}
          <section key={run} className="px-6 py-16 text-center">
            <h2 className={`text-3xl font-medium transition-colors duration-1000 sm:text-4xl ${dim ? "text-ivory" : ""}`}>A few wishes, <em className="italic text-[var(--accent)]">floating by</em></h2>
            <p className={`mt-2 ${dim ? "text-ivory/75" : "text-charcoal/80"}`}>Pop a balloon to read one.</p>
            <div className="relative mx-auto mt-8 h-72 max-w-md sm:h-80 sm:max-w-2xl lg:max-w-3xl">
              {list.map((_, i) => {
                const st = state[i] ?? "idle";
                if (st === "gone") return null;
                return (
                  <button key={i} type="button" disabled={st !== "idle"} onClick={() => pop(i)} aria-label={`Pop balloon ${i + 1} to read a wish`} className={`float absolute w-[19%] min-w-[56px] ${st === "popping" ? "balloon-pop" : ""}`} style={{ left: `${[1, 21, 41, 60, 79][i % 5]}%`, top: `${[22, 0, 30, 6, 34][i % 5]}%`, ["--delay" as string]: `${-i * 1.3}s`, ["--amp" as string]: "12px" }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={BALLOON_SPRITES[i % BALLOON_SPRITES.length]} alt="" className="h-auto w-full transition-transform active:[transform:scale(1.12,0.9)]" />
                  </button>
                );
              })}
              {found.length === 0 && <p className="absolute inset-x-0 bottom-0 text-sm text-charcoal/75">Tap a balloon</p>}
            </div>
            {/* wishes stay readable after the balloons are gone */}
            <ul className="mx-auto mt-4 flex max-w-2xl flex-wrap justify-center gap-3" aria-label="Wishes you have found" aria-live="polite">
              {found.map((w, k) => (
                <li key={w} className="note-in max-w-[16rem] rounded-xl border border-plum/10 bg-ivory px-4 py-3 text-left text-sm leading-snug text-plum shadow-soft" style={{ ["--r" as string]: `${[-1.5, 1.2, -0.8, 1.6, -1][k % 5]}deg` }}>
                  <span className="hand block text-lg text-gold-deep">wish {k + 1}</span>{list[w]}
                </li>
              ))}
            </ul>
            {done && (
              <div className="relative mt-8" role="status">
                {!reduced && <Burst count={24} spread={140} className="left-1/2 top-0" />}
                <p className="note-in font-heading text-2xl italic text-[var(--accent)]">Every wish found. Now that is a celebration.</p>
                <button type="button" onClick={replay} className="btn btn-ghost mt-4 !min-h-11 !px-5 !py-2 text-sm">Replay the balloons</button>
              </div>
            )}
          </section>

          <div ref={dimEnd} aria-hidden className="h-px" />

          {/* 5. Memory journey: chapters you can flip, enlarge and read */}
          {photos.length > 0 && (
            <section className="overflow-hidden px-5 py-14 sm:px-8 lg:py-24" style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.6), rgba(246,217,227,0.55))" }}>
              <div className="mx-auto max-w-[1280px]">
                <Reveal className="text-center">
                  <p className="hand text-3xl text-[var(--accent)]">a little journey</p>
                  <h2 className="text-[clamp(2rem,4.5vw,3.4rem)] font-medium">Memories we <em className="italic text-[var(--accent)]">made</em></h2>
                  <p className="mt-2 text-sm text-charcoal/75">Tap a photo to flip it for a note, or enlarge it.</p>
                </Reveal>
                <ol className="mt-10 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
                  {photos.map((p, i) => (
                    <ScrollScene as="li" key={p.id} className={i % 2 ? "lg:mt-14" : ""}>
                      <Depth depth={[30, -40, 50, -30][i % 4]}>
                        <div style={{ transform: "translateY(calc((1 - var(--r, 1)) * 70px)) rotate(calc((1 - var(--r, 1)) * 5deg))", opacity: "calc(0.25 + 0.75 * var(--r, 1))" }}>
                          <p className="hand mb-1 text-center text-xl text-plum/85">chapter {i + 1}</p>
                          <PolaroidFrame photo={p} rotate={[-2.5, 2, 1.5, -2][i % 4]} note={p.caption ? `Remember: ${p.caption}` : undefined} onExpand={() => lb.open(i)} />
                        </div>
                      </Depth>
                    </ScrollScene>
                  ))}
                </ol>
              </div>
              <Lightbox photos={photos} index={lb.index} onClose={lb.close} onIndex={lb.set} />
            </section>
          )}

          {/* 6. Hidden gift + final letter */}
          <section className="px-6 py-24 text-center">
            <div className="relative mx-auto w-28">
              <button type="button" onClick={() => { setGift((g) => !g); setBurst((b) => b + 1); }} aria-expanded={gift} aria-label={gift ? "Close the hidden gift" : "Open the hidden gift"} className="group block w-full">
                <Image src="/assets/gift-box-closed-320.webp" alt="" width={320} height={320} sizes="112px" className="h-auto w-full drop-shadow-[0_14px_12px_rgba(107,54,87,0.3)] transition-transform duration-500 group-hover:-translate-y-1 group-active:scale-90" />
              </button>
            </div>
            {!gift ? <p className="mt-3 text-sm text-charcoal/75">One last little gift is hiding here.</p> : <p className="note-in mx-auto mt-4 max-w-sm font-heading text-2xl italic text-[var(--accent)]" role="status">{x(c, "giftNote", "You are the best gift.")}</p>}
            <div className="mx-auto mt-14 max-w-lg rounded-md bg-[#fff6e8] p-8 text-left shadow-object" style={{ backgroundImage: "url(/assets/paper-texture-640.webp)", backgroundSize: "cover" }}>
              <p className="hand text-3xl text-plum">Dear {name},</p>
              <p className="mt-3 font-heading text-lg leading-relaxed">Thank you for being exactly who you are. Today is yours.</p>
              <p className="hand mt-5 text-2xl text-plum">{c.senderName ? `with love, ${c.senderName}` : "with love"}</p>
            </div>
            <button type="button" onClick={() => { replay(); scene.replay(); setDim(false); window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" }); }} className="btn btn-ghost mt-10 !min-h-11 !px-5 !py-2 text-sm">Replay the celebration</button>
          </section>
        </>
      )}
    </div>
  );
}
