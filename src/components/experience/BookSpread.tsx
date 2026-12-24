"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sfx } from "@/lib/sound";
import { v5 } from "@/lib/v5";
import { usePrefersReducedMotion } from "@/components/ui/hooks";

/**
 * Scrapbook for Our Little Memories (Assets 94A/B/D).
 * Closed cover (94A) opens to the open-book art (94B). Desktop shows a TWO-page spread on the open book;
 * phones show ONE page at a time. Every page is real HTML placed in the measured page rectangles
 * of the artwork, so nothing is baked into an image. Turning a page swings a paper leaf (with the 94D curl shading) over the spine.
 */
const L = { x: 4.5, y: 1.5, w: 43.5, h: 76 }; // % of the 1423x724 open-book art: left page (measured: x 64-683, y 11-556)
const R = { x: 51.2, y: 1.8, w: 43.5, h: 75.4 }; // right page (x 728-1367, y 13-560)

export function BookSpread({ pages, title, subtitle }: { pages: React.ReactNode[]; title: string; subtitle?: string }) {
  const reduced = usePrefersReducedMotion();
  const [wide, setWide] = useState(false);
  const [opened, setOpened] = useState(false);
  const [i, setI] = useState(0); // spread index on desktop, page index on mobile
  const [flip, setFlip] = useState<0 | 1 | -1>(0);
  const root = useRef<HTMLDivElement>(null);
  const touch = useRef<number | null>(null);
  const timer = useRef<number>(0);
  const timer2 = useRef<number>(0);
  /** While a leaf is turning, the page it is landing on keeps its old content until the leaf arrives. */
  const [lag, setLag] = useState<number | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 900px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => { mq.removeEventListener("change", on); window.clearTimeout(timer.current); window.clearTimeout(timer2.current); };
  }, []);

  const total = wide ? Math.ceil(pages.length / 2) : pages.length;
  const at = Math.min(i, total - 1);
  useEffect(() => { setI((v) => Math.min(v, total - 1)); }, [total]);

  const go = useCallback((d: 1 | -1) => {
    if (flip !== 0) return;
    const next = at + d;
    if (next < 0 || next >= total) return;
    sfx("pageTurn");
    if (reduced) { setI(next); return; }
    setFlip(d); setLag(at);
    // the exposed page changes as the leaf passes upright; the landing page changes only once the leaf has landed
    timer.current = window.setTimeout(() => setI(next), 480);
    timer2.current = window.setTimeout(() => { setLag(null); setFlip(0); }, 900);
  }, [at, total, flip, reduced]);

  useEffect(() => {
    const el = root.current;
    if (!el || !opened) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
    };
    el.addEventListener("keydown", key);
    return () => el.removeEventListener("keydown", key);
  }, [opened, go]);

  const dur = reduced ? "0.01s" : "0.9s";
  const pageBox = "overflow-y-auto overflow-x-hidden no-scrollbar p-[3%]";

  return (
    <div ref={root} className="mx-auto w-full">
      {!opened ? (
        <div className="relative mx-auto w-full max-w-[34rem]" style={{ aspectRatio: "1100 / 793" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={v5("scrapbook-closed")} alt="" width={1100} height={793} className="absolute inset-0 h-full w-full drop-shadow-[0_24px_30px_rgba(36,29,53,0.35)]" draggable={false} />
          <div className="absolute inset-x-[22%] top-[26%] text-center">
            <p className="hand text-[clamp(1rem,4.4vw,1.5rem)] leading-tight text-plum/90">{subtitle}</p>
            <h3 className="mt-1 font-heading text-[clamp(1.35rem,6.4vw,2.2rem)] leading-[1.05] text-plum">{title}</h3>
          </div>
          <button type="button" onClick={() => { sfx("pageTurn"); setOpened(true); }} className="absolute inset-0 flex items-end justify-center pb-[9%]" aria-label={`Tap to open the scrapbook: ${title}`}>
            <span className="rounded-full bg-plum px-5 py-2.5 text-sm font-medium text-ivory shadow-object">Tap to open</span>
          </button>
        </div>
      ) : wide ? (
        <div className="relative mx-auto w-full max-w-[64rem]" style={{ aspectRatio: "1423 / 724", perspective: "2600px" }} onPointerDown={(e) => { touch.current = e.clientX; }} onPointerUp={(e) => { if (touch.current === null) return; const dx = e.clientX - touch.current; touch.current = null; if (Math.abs(dx) > 70) go(dx < 0 ? 1 : -1); }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={v5("scrapbook-open")} alt="" width={1423} height={724} className="absolute inset-0 h-full w-full drop-shadow-[0_22px_28px_rgba(36,29,53,0.3)]" draggable={false} />
          <section aria-label={`Left page, spread ${at + 1} of ${total}`} className={`absolute ${pageBox}`} style={{ left: `${L.x}%`, top: `${L.y}%`, width: `${L.w}%`, height: `${L.h}%` }} tabIndex={0}>{pages[(flip === 1 && lag !== null ? lag : at) * 2]}</section>
          <section aria-label={`Right page, spread ${at + 1} of ${total}`} className={`absolute ${pageBox}`} style={{ left: `${R.x}%`, top: `${R.y}%`, width: `${R.w}%`, height: `${R.h}%` }} tabIndex={0}>{pages[(flip === -1 && lag !== null ? lag : at) * 2 + 1] ?? <div className="h-full" />}</section>
          {/* Asset 94D: a subtle lifted corner on the right page */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img aria-hidden src={v5("paper-curl")} alt="" width={480} height={511} draggable={false} className="pointer-events-none absolute z-[5] opacity-90" style={{ left: `${R.x + R.w - 6.2}%`, top: `${R.y + R.h - 9.2}%`, width: "6.6%", mixBlendMode: "multiply" }} />
          {flip !== 0 && (
            <>
            <div aria-hidden className="pointer-events-none absolute z-[9]" style={{ left: `${flip === 1 ? L.x : R.x}%`, top: `${R.y}%`, width: `${R.w}%`, height: `${R.h}%`, animation: `book-turn-shade ${dur} ease-in-out forwards`, background: `linear-gradient(${flip === 1 ? 270 : 90}deg, rgba(36,29,53,.34), rgba(36,29,53,0) 70%)` }} />
            <div aria-hidden className="pointer-events-none absolute z-10" style={{ left: `${flip === 1 ? R.x : L.x}%`, top: `${R.y}%`, width: `${R.w}%`, height: `${R.h}%`, transformOrigin: flip === 1 ? "0% 50%" : "100% 50%", animation: `${flip === 1 ? "book-turn-next" : "book-turn-prev"} ${dur} cubic-bezier(.45,.05,.2,1) forwards`, backgroundImage: `linear-gradient(${flip === 1 ? 90 : 270}deg, rgba(36,29,53,.28), rgba(255,250,242,0) 40%), url(/assets/paper-texture-640.webp)`, backgroundSize: "cover", borderRadius: 3, boxShadow: "0 10px 30px -8px rgba(36,29,53,.5)" }} />
            </>
          )}
        </div>
      ) : (
        <div className="relative mx-auto w-full max-w-[26rem]" style={{ aspectRatio: "3 / 4.1", perspective: "1800px" }} onPointerDown={(e) => { touch.current = e.clientX; }} onPointerUp={(e) => { if (touch.current === null) return; const dx = e.clientX - touch.current; touch.current = null; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); }}>
          <div aria-hidden className="absolute inset-0 rounded-xl" style={{ background: "linear-gradient(135deg,#cdb9ea,#b9a2de 60%,#c5b0e6)", boxShadow: "0 22px 34px -22px rgba(36,29,53,.55), inset 0 0 0 2px rgba(226,188,118,.75)" }} />
          <section aria-label={`Page ${at + 1} of ${total}`} className={`absolute inset-[3%] rounded-[4px] bg-[#fffaf2] shadow-[0_6px_18px_-8px_rgba(36,29,53,0.4)] ${pageBox} !p-[6%]`} style={{ backgroundImage: "url(/assets/paper-texture-640.webp)", backgroundSize: "cover" }} tabIndex={0}>{pages[at]}</section>
          {flip !== 0 && <div aria-hidden className="pointer-events-none absolute inset-[3%] z-10 rounded-[4px]" style={{ transformOrigin: flip === 1 ? "0% 50%" : "100% 50%", animation: `${flip === 1 ? "book-turn-next" : "book-turn-prev"} ${dur} cubic-bezier(.45,.05,.2,1) forwards`, backgroundImage: "url(/assets/paper-texture-640.webp)", backgroundSize: "cover", boxShadow: "0 10px 30px -8px rgba(36,29,53,.5)" }} />}
        </div>
      )}

      {opened && (
        <div className="mt-6 flex items-center justify-center gap-4" role="group" aria-label="Scrapbook pages">
          <button type="button" onClick={() => go(-1)} disabled={at === 0} className="btn btn-ghost !min-h-11 !px-5 !py-2 text-sm disabled:opacity-40">Previous</button>
          <p className="min-w-[6.5rem] text-center text-sm text-charcoal/80" aria-live="polite">{wide ? `Spread ${at + 1} of ${total}` : `Page ${at + 1} of ${total}`}</p>
          <button type="button" onClick={() => go(1)} disabled={at === total - 1} className="btn btn-primary !min-h-11 !px-5 !py-2 text-sm disabled:opacity-40">Next</button>
        </div>
      )}
      {opened && (
        <p className="mt-3 text-center text-xs text-charcoal/75">
          <button type="button" onClick={() => { setOpened(false); setI(0); }} className="underline underline-offset-4">Close the scrapbook</button> · swipe or use the arrow keys
        </p>
      )}
    </div>
  );
}
