"use client";

import { useEffect, useRef, useState } from "react";
import { sfx } from "@/lib/sound";
import { HEARTS } from "@/lib/v5";

/**
 * Crystal hearts (Assets 96A-F), one per reason. Layout adapts to the count (1 to 24): a few large hearts, or a compact grid.
 * Each heart is a real <button>: keyboard focusable, labelled, shows found state, and opens its reason in a single stable panel below
 * so the grid never jumps. Progress is announced; finding the last one calls onAll once.
 */
export function CrystalHearts({ items, onAll, dark = true }: { items: string[]; onAll?: () => void; dark?: boolean }) {
  const [found, setFound] = useState<Set<number>>(new Set());
  const [open, setOpen] = useState<number | null>(null);
  const done = useRef(false);
  const n = items.length;
  useEffect(() => { if (!done.current && n > 0 && found.size === n) { done.current = true; onAll?.(); } }, [found, n, onAll]);
  if (n === 0) return null;
  const size = n <= 4 ? "w-[7.5rem] sm:w-36" : n <= 9 ? "w-[5.6rem] sm:w-28" : n <= 16 ? "w-[4.4rem] sm:w-24" : "w-[3.6rem] sm:w-20";
  const tap = (i: number) => { sfx(found.size + 1 >= n && !found.has(i) ? "confetti" : "heart"); setOpen(i); setFound((f) => new Set(f).add(i)); };
  const pct = Math.round((found.size / n) * 100);
  return (
    <div className="mx-auto max-w-3xl text-center">
      <div className="mx-auto mb-5 max-w-xs" role="group" aria-label="Progress">
        <p className={`text-sm ${dark ? "text-ivory/85" : "text-charcoal/80"}`} aria-live="polite">{found.size === n ? `All ${n} reason${n > 1 ? "s" : ""} found` : `${found.size} of ${n} reason${n > 1 ? "s" : ""} found`}</p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-valuemin={0} aria-valuemax={n} aria-valuenow={found.size} aria-label="Reasons found">
          <div className="h-full rounded-full bg-gradient-to-r from-[#ffd58a] to-[#e28da8] transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <ul className="mx-auto flex flex-wrap justify-center gap-x-2 gap-y-1 sm:gap-x-3" role="list">
        {items.map((t, i) => {
          const isFound = found.has(i);
          const h = HEARTS[i % HEARTS.length]!;
          return (
            <li key={i}>
              <button type="button" onClick={() => tap(i)} aria-pressed={open === i} aria-label={isFound ? `Reason ${i + 1}: ${t}` : `Reveal reason ${i + 1} of ${n}`}
                className={`group relative block rounded-2xl p-1 transition-transform duration-300 hover:scale-110 focus-visible:scale-110 ${size}`} style={{ touchAction: "manipulation" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={h.src} alt="" draggable={false} width={420} height={383} className={`pointer-events-none h-auto w-full transition-[filter,opacity] duration-500 ${isFound ? "opacity-100 drop-shadow-[0_0_16px_rgba(255,213,138,.8)]" : "opacity-70 saturate-[.65] heart-idle"} ${open === i ? "scale-105" : ""}`} style={{ animationDelay: `${-(i % 5) * 0.5}s` }} />
                {isFound && <span aria-hidden className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-[#ffd58a] text-[0.7rem] font-bold text-plum">{i + 1}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-5 min-h-[6rem]" aria-live="polite">
        {open !== null ? (
          <p key={open} className="note-in mx-auto max-w-md break-words rounded-2xl border border-[#e2bc76]/40 bg-[#1d1530]/80 px-5 py-4 font-heading text-xl leading-snug text-ivory backdrop-blur-sm">{items[open]}</p>
        ) : (
          <p className="text-sm text-ivory/75">Tap a heart to open it</p>
        )}
      </div>
    </div>
  );
}
