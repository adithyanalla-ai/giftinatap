"use client";

import { useEffect, useRef, useState } from "react";
import { sfx, type Sfx } from "@/lib/sound";
import { ScrollScene } from "@/components/scroll";
import { usePrefersReducedMotion } from "@/components/ui/hooks";
import { Lightbox, SampleTag, SmartImg, isSample, useLightbox } from "@/templates/media";
import type { PhotoSlot } from "@/lib/templates/types";

/** Lines of a textarea field, trimmed, empty lines dropped, capped. */
export const lines = (s: string, max = 24) => s.split("\n").map((t) => t.trim()).filter(Boolean).slice(0, max);
/** "a | b" pairs, used for inside jokes (front | back). */
export const pairs = (s: string, max = 12) => lines(s, max).map((l) => { const [a, ...b] = l.split("|"); return { a: (a ?? "").trim(), b: b.join("|").trim() }; });

/** A story chapter. `tall` chapters hold a scene; plain ones size to their content so there is no dead space. */
export function Chapter({ id, children, className = "", tall = false, label }: { id?: string; children: React.ReactNode; className?: string; tall?: boolean; label?: string }) {
  return (
    <ScrollScene as="section" className={`relative isolate overflow-hidden px-5 py-14 sm:px-8 sm:py-20 ${tall ? "min-h-[88svh] flex flex-col justify-center" : ""} ${className}`}>
      {id && <span id={id} className="absolute -top-px" aria-hidden />}
      {label && <h2 className="sr-only">{label}</h2>}
      {children}
    </ScrollScene>
  );
}

/** A paper letter. The body keeps the sender's line breaks. */
export function Letter({ to, body, from, tone = "light", className = "" }: { to?: string; body: string; from?: string; tone?: "light" | "dark"; className?: string }) {
  return (
    <article className={`mx-auto max-w-xl rounded-[1.4rem] px-6 py-8 shadow-object sm:px-10 sm:py-10 ${tone === "dark" ? "bg-white/10 text-ivory" : "bg-[#fffaf4] text-midnight"} ${className}`} style={{ backgroundImage: tone === "dark" ? undefined : "repeating-linear-gradient(transparent 0 31px, rgba(107,54,87,.07) 31px 32px)" }}>
      {to && <p className="hand text-3xl text-plum" style={tone === "dark" ? { color: "#e2bc76" } : undefined}>Dear {to},</p>}
      <p className="mt-3 whitespace-pre-line font-heading text-[1.12rem] leading-8">{body}</p>
      {from && <p className="hand mt-5 text-right text-3xl" style={{ color: tone === "dark" ? "#ffb8a0" : "var(--accent, #6b3657)" }}>{from}</p>}
    </article>
  );
}

/**
 * Layered polaroid deck: photographs slightly overlap with dates and captions written on the white border.
 * Each one opens in the lightbox. `dates` lines up with photos by index.
 */
export function PolaroidDeck({ photos, dates = [], tone = "light" }: { photos: PhotoSlot[]; dates?: string[]; tone?: "light" | "dark" }) {
  const lb = useLightbox();
  if (photos.length === 0) return null;
  const tilt = [-4, 3, -2, 4, -3, 2];
  return (
    <>
      <ul className="mx-auto grid max-w-5xl grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-3 sm:gap-y-6 lg:grid-cols-4" role="list">
        {photos.map((p, i) => (
          <li key={p.id} className={`relative ${i % 2 ? "mt-8 sm:mt-0" : ""} ${i % 3 === 1 ? "sm:mt-12" : ""}`} style={{ zIndex: i % 3 }}>
            <button type="button" onClick={() => lb.open(i)} className="polaroid group block w-full bg-[#fffdf9] p-2 pb-9 text-left shadow-object transition-transform duration-500 hover:-translate-y-1 hover:rotate-0 focus-visible:rotate-0" style={{ rotate: `${tilt[i % tilt.length]}deg` }}><span className="sr-only">Open photo: </span>
              <span className="relative block aspect-[4/5] overflow-hidden bg-blush">
                <SmartImg src={p.src!} alt="" slot={p} sizes="(min-width:1024px) 260px, 46vw" />
                {isSample(p) && <SampleTag className="right-1 top-1" />}
              </span>
              <span className="absolute inset-x-2 bottom-1.5 flex items-baseline justify-between gap-2 text-plum">
                <span className="hand truncate text-lg leading-none">{p.caption}</span>
                {dates[i] && <span className="shrink-0 text-[0.62rem] uppercase tracking-[0.14em] text-charcoal/75">{dates[i]}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className={`mt-6 text-center text-xs ${tone === "dark" ? "text-ivory/60" : "text-charcoal/75"}`}>Tap a photo to see it bigger</p>
      <Lightbox photos={photos} index={lb.index} onClose={lb.close} onIndex={lb.set} />
    </>
  );
}

/**
 * Tap-to-reveal hearts. Each heart is a real button; the hidden message appears in a card below and is also
 * kept in a polite live region. Progress is announced as text, never colour alone.
 * Works for 1 to 24 items: few items get large hearts, long lists switch to a compact grid.
 */
export function TapHearts({ items, noun = "reason", tone = "light", onAll, glyph = "♥" }: { items: string[]; noun?: string; tone?: "light" | "dark"; onAll?: () => void; glyph?: string }) {
  const [found, setFound] = useState<Set<number>>(new Set());
  const [open, setOpen] = useState<number | null>(null);
  const done = useRef(false);
  const n = items.length;
  const dark = tone === "dark";
  const many = n > 12;
  useEffect(() => {
    if (!done.current && n > 0 && found.size === n) { done.current = true; onAll?.(); }
  }, [found, n, onAll]);
  if (n === 0) return null;
  const tap = (i: number) => { sfx(found.size + 1 >= n && !found.has(i) ? "confetti" : "heart"); setOpen(i); setFound((f) => new Set(f).add(i)); };
  const pct = Math.round((found.size / n) * 100);
  return (
    <div className="mx-auto max-w-3xl text-center">
      <div className="mx-auto mb-5 max-w-xs" role="group" aria-label="Progress">
        <p className={`text-sm ${dark ? "text-ivory/80" : "text-charcoal/75"}`} aria-live="polite">{found.size === n ? `All ${n} ${noun}s found` : `${found.size} of ${n} ${noun}s found`}</p>
        <div className={`mt-2 h-1.5 overflow-hidden rounded-full ${dark ? "bg-white/20" : "bg-plum/15"}`} role="progressbar" aria-valuemin={0} aria-valuemax={n} aria-valuenow={found.size} aria-label={`${noun}s found`}>
          <div className="h-full rounded-full bg-gradient-to-r from-[#ffb8a0] to-[#e28da8] transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <ul className={`mx-auto flex flex-wrap justify-center ${many ? "gap-2" : "gap-3 sm:gap-4"}`} role="list">
        {items.map((t, i) => {
          const isFound = found.has(i);
          return (
            <li key={i}>
              <button type="button" onClick={() => tap(i)} aria-label={isFound ? `${noun} ${i + 1}: ${t}` : `Reveal ${noun} ${i + 1} of ${n}`} aria-pressed={open === i}
                className={`heart-btn grid place-items-center rounded-full transition-transform duration-300 hover:scale-110 focus-visible:scale-110 ${many ? "h-12 w-12 text-2xl" : "h-14 w-14 text-3xl sm:h-16 sm:w-16 sm:text-4xl"} ${isFound ? "bg-white text-[#d9577f] shadow-object" : dark ? "bg-white/10 text-[#ffb8a0] ring-1 ring-white/30" : "bg-[#f6d9e3] text-plum ring-1 ring-plum/20"} ${open === i ? "scale-110 ring-2 ring-[#e2bc76]" : ""}`}>
                <span aria-hidden className={isFound ? "" : "heart-idle"} style={{ animationDelay: `${-(i % 5) * 0.4}s` }}>{isFound ? glyph : "♡"}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-6 min-h-[5.5rem]" aria-live="polite">
        {open !== null ? (
          <p key={open} className={`note-in mx-auto max-w-md rounded-2xl px-5 py-4 font-heading text-xl leading-snug ${dark ? "bg-white/10 text-ivory" : "bg-white text-midnight shadow-object"}`}>{items[open]}</p>
        ) : (
          <p className={`text-sm ${dark ? "text-ivory/65" : "text-charcoal/75"}`}>Tap a heart to open it</p>
        )}
      </div>
    </div>
  );
}

/** Slow ambient light that follows the chapter's own scroll progress (CSS only, reads --p). */
export function Glow({ color = "rgba(255,184,160,.45)", className = "" }: { color?: string; className?: string }) {
  return <div aria-hidden className={`glow pointer-events-none absolute -z-10 rounded-full blur-3xl ${className}`} style={{ background: color }} />;
}

/** Hook: true once an element has been seen, so a one-shot entrance never replays. */
export function useSeen<T extends Element>() {
  const ref = useRef<T | null>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setSeen(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, seen] as const;
}

export { usePrefersReducedMotion };

/** Tap-to-flip cards (front: a prompt, back: the answer). Real buttons, state announced by text, not motion. */
export function FlipCards({ items, tone = "light" }: { items: { a: string; b: string }[]; tone?: "light" | "dark" }) {
  const [open, setOpen] = useState<Set<number>>(new Set());
  if (items.length === 0) return null;
  const toggle = (i: number) => setOpen((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  const dark = tone === "dark";
  return (
    <ul className="mx-auto grid max-w-4xl gap-3 sm:grid-cols-2" role="list">
      {items.map((it, i) => {
        const on = open.has(i);
        return (
          <li key={i}>
            <button type="button" onClick={() => toggle(i)} aria-expanded={on} className={`block min-h-[5.5rem] w-full rounded-2xl px-5 py-4 text-left transition-all duration-500 ${on ? (dark ? "bg-[#ffb8a0] text-midnight" : "bg-plum text-ivory") : dark ? "bg-white/10 text-ivory ring-1 ring-white/25" : "bg-white text-midnight shadow-object"}`} style={{ rotate: on ? "0deg" : `${i % 2 ? 0.8 : -0.8}deg` }}>
              <span className="block font-heading text-lg leading-snug">{it.a}</span>
              {it.b && <span className={`mt-2 block overflow-hidden text-base transition-all duration-500 ${on ? "max-h-40 opacity-100" : "max-h-0 opacity-0"}`}>{it.b}</span>}
              {it.b && !on && <span className="mt-1 block text-xs opacity-85">Tap to reveal</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Timers that are always cleared on unmount, for stepped character moments. */
/** Steps through `total` poses. `fx` plays once at pose index `fxAt` so the sound lands with the action, not before it. */
export function useStepper(total: number, ms = 420, fx?: Sfx, fxAt = 1) {
  const [step, setStep] = useState(0);
  const [running, setRunning] = useState(false);
  const t = useRef<number[]>([]);
  useEffect(() => () => t.current.forEach((x) => window.clearTimeout(x)), []);
  const reduced = usePrefersReducedMotion();
  const play = () => {
    if (running) return;
    t.current.forEach((x) => window.clearTimeout(x)); t.current = [];
    if (reduced) { setStep(total - 1); if (fx) sfx(fx); return; }
    setRunning(true); setStep(0);
    if (fx && fxAt <= 0) sfx(fx);
    for (let i = 1; i < total; i++) t.current.push(window.setTimeout(() => { setStep(i); if (fx && i === fxAt) sfx(fx); if (i === total - 1) setRunning(false); }, i * ms));
  };
  const reset = () => { t.current.forEach((x) => window.clearTimeout(x)); t.current = []; setStep(0); setRunning(false); };
  return { step, running, play, reset, done: step === total - 1 && !running };
}
