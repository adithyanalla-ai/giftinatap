"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sfx } from "@/lib/sound";
import { v5 } from "@/lib/v5";
import { usePrefersReducedMotion } from "@/components/ui/hooks";
import { PageLeaf, type LeafRect } from "./PageLeaf";
import { TURN_STRIPS } from "@/lib/motion/page-turn";

/**
 * Scrapbook for Our Little Memories (Assets 94A/B/D).
 * Closed cover (94A) opens to the open-book art (94B). Desktop shows a TWO-page spread on the open book;
 * phones show ONE page at a time. Every page is real HTML placed in the measured page rectangles
 * of the artwork, so nothing is baked into an image. Turning a page (V5.9) plays a curved, two-sided paper leaf over the spine: it lifts at the free edge, curls towards the spine, crosses it
 * and settles flat, carrying the 94D lifted-corner artwork on its free edge. See PageLeaf and lib/motion/page-turn.
 */
const L = { x: 4.5, y: 1.5, w: 43.5, h: 76 }; // % of the 1423x724 open-book art: left page (measured: x 64-683, y 11-556)
const R = { x: 51.2, y: 1.8, w: 43.5, h: 75.4 }; // right page (x 728-1367, y 13-560)

const SPINE_X = (L.x + L.w + R.x) / 2; // 49.6: the axis a "previous" turn is mirrored about
const TURN_MS = 880;
const BLANK = <div className="h-full" />;
/** Width of the lifted-corner artwork: exactly one leaf strip, so it can ride the free edge of the turning page. */
const CORNER_W = R.w / TURN_STRIPS;
const CORNER_H = CORNER_W * (511 / 480) * (1423 / 724);

type Turn = { dir: 1 | -1; to: number; scroll: number };

export function BookSpread({ pages, title, subtitle }: { pages: React.ReactNode[]; title: string; subtitle?: string }) {
  const reduced = usePrefersReducedMotion();
  const [wide, setWide] = useState(false);
  const [opened, setOpened] = useState(false);
  const [opening, setOpening] = useState(false);
  const [i, setI] = useState(0); // spread index on desktop, page index on mobile
  const [turn, setTurn] = useState<Turn | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const touch = useRef<number | null>(null);
  const leftRef = useRef<HTMLElement | null>(null);
  const rightRef = useRef<HTMLElement | null>(null);
  const singleRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 900px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const total = wide ? Math.ceil(pages.length / 2) : pages.length;
  const at = Math.min(i, total - 1);
  useEffect(() => { setI((v) => Math.min(v, total - 1)); }, [total]);

  /** A turn in progress is committed exactly once, when the leaf has landed. Further requests are ignored until then (no skipped pages). */
  const go = useCallback((d: 1 | -1) => {
    if (turn) return;
    const next = at + d;
    if (next < 0 || next >= total) return;
    sfx("pageTurn");
    if (reduced) { setI(next); return; }
    const src = wide ? (d === 1 ? rightRef.current : leftRef.current) : singleRef.current;
    setTurn({ dir: d, to: next, scroll: src?.scrollTop ?? 0 });
  }, [at, total, turn, reduced, wide]);
  const landed = useCallback(() => { setTurn((t) => { if (t) setI(t.to); return null; }); }, []);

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

  const open = () => { sfx("pageTurn"); setOpened(true); if (!reduced) { setOpening(true); window.setTimeout(() => setOpening(false), 900); } };
  const pageBox = "overflow-y-auto overflow-x-hidden no-scrollbar p-[3%]";
  const fade = reduced ? "book-fade 160ms ease-out both" : undefined;
  const pg = (n: number) => pages[n] ?? BLANK;

  // What is on each page WHILE a turn plays: the page being uncovered already shows its new content, the page being covered keeps its old one.
  const leftIdx = turn ? (turn.dir === 1 ? at * 2 : turn.to * 2) : at * 2;
  const rightIdx = turn ? (turn.dir === 1 ? turn.to * 2 + 1 : at * 2 + 1) : at * 2 + 1;
  const leafFront = turn ? (turn.dir === 1 ? pg(at * 2 + 1) : pg(at * 2)) : null;
  const leafBack = turn ? (turn.dir === 1 ? pg(turn.to * 2) : pg(turn.to * 2 + 1)) : null;
  // The leaf hinges on the spine, so it runs from the spine to the outer edge: the page plus the strip of gutter beside it.
  const rightLeaf: LeafRect = { x: SPINE_X, y: R.y, w: R.x + R.w - SPINE_X, h: R.h };
  const leftLeaf: LeafRect = { x: L.x, y: L.y, w: SPINE_X - L.x, h: L.h };
  const wideRect: LeafRect = turn?.dir === -1 ? { x: SPINE_X, y: L.y, w: rightLeaf.w, h: L.h } : rightLeaf;
  const wideLanding: LeafRect = turn?.dir === -1 ? rightLeaf : leftLeaf;
  const gutterPct = ((R.x - SPINE_X) / rightLeaf.w) * 100;
  // the single-page layout keeps its measured box in one place so the leaf and the page can never disagree
  const ONE: LeafRect = { x: 3, y: 3, w: 94, h: 94 };

  return (
    <div ref={root} className="mx-auto w-full" data-book data-turn-state={turn ? (turn.dir === 1 ? "next" : "prev") : "rest"}>
      {!opened ? (
        <div className="relative mx-auto w-full max-w-[34rem]" style={{ aspectRatio: "1100 / 793" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={v5("scrapbook-closed")} alt="" width={1100} height={793} className="absolute inset-0 h-full w-full drop-shadow-[0_24px_30px_rgba(36,29,53,0.35)]" draggable={false} />
          <div className="absolute inset-x-[22%] top-[26%] text-center">
            <p className="hand text-[clamp(1rem,4.4vw,1.5rem)] leading-tight text-plum/90">{subtitle}</p>
            <h3 className="mt-1 font-heading text-[clamp(1.35rem,6.4vw,2.2rem)] leading-[1.05] text-plum">{title}</h3>
          </div>
          <button type="button" onClick={open} className="absolute inset-0 flex items-end justify-center pb-[9%]" aria-label={`Tap to open the scrapbook: ${title}`}>
            <span className="rounded-full bg-plum px-5 py-2.5 text-sm font-medium text-ivory shadow-object">Tap to open</span>
          </button>
        </div>
      ) : wide ? (
        <div className="relative mx-auto w-full max-w-[64rem]" data-book-box onPointerDown={(e) => { touch.current = e.clientX; }} onPointerUp={(e) => { if (touch.current === null) return; const dx = e.clientX - touch.current; touch.current = null; if (Math.abs(dx) > 70) go(dx < 0 ? 1 : -1); }} style={{ aspectRatio: "1423 / 724", animation: opening ? "book-open-in 700ms cubic-bezier(.2,.7,.2,1) both" : undefined }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={v5("scrapbook-open")} alt="" width={1423} height={724} className="absolute inset-0 h-full w-full drop-shadow-[0_22px_28px_rgba(36,29,53,0.3)]" draggable={false} />
          <section aria-label={`Left page, spread ${at + 1} of ${total}`} className={`absolute ${pageBox}`} data-page="left" style={{ left: `${L.x}%`, top: `${L.y}%`, width: `${L.w}%`, height: `${L.h}%`, animation: fade }} tabIndex={turn ? -1 : 0} key={`l${leftIdx}`} ref={(el) => { if (!turn) leftRef.current = el; }}>{pg(leftIdx)}</section>
          <section aria-label={`Right page, spread ${at + 1} of ${total}`} className={`absolute ${pageBox}`} data-page="right" style={{ left: `${R.x}%`, top: `${R.y}%`, width: `${R.w}%`, height: `${R.h}%`, animation: fade }} tabIndex={turn ? -1 : 0} ref={(el) => { if (!turn) rightRef.current = el; }} key={`r${rightIdx}`}>{pg(rightIdx)}</section>
          {/* spine shading: a soft, constant crease where the pages meet */}
          <div aria-hidden className="pointer-events-none absolute z-[4]" style={{ left: `${SPINE_X - 3.2}%`, top: `${R.y}%`, width: "6.4%", height: `${R.h}%`, background: "linear-gradient(90deg, rgba(36,29,53,0), rgba(36,29,53,.13) 46%, rgba(36,29,53,.2) 50%, rgba(36,29,53,.13) 54%, rgba(36,29,53,0))" }} />
          {/* Asset 94D: the lifted corner on the right page. It becomes part of the turning leaf, so it is hidden while a turn plays. */}
          {!turn && at < total - 1 && (
            // eslint-disable-next-line @next/next/no-img-element
            <img aria-hidden src={v5("paper-curl")} alt="" width={480} height={511} draggable={false} className="pointer-events-none absolute z-[5] opacity-90" data-corner style={{ left: `${R.x + R.w - CORNER_W}%`, top: `${R.y + R.h - CORNER_H}%`, width: `${CORNER_W}%`, mixBlendMode: "multiply" }} />
          )}
          {turn && (
            <PageLeaf key={`${at}-${turn.dir}`} front={leafFront} back={leafBack} rect={wideRect} landingRect={wideLanding} mirror={turn.dir === -1} spineX={SPINE_X}
              padPct={(3 / rightLeaf.w) * 100} gutterPct={gutterPct} durationMs={TURN_MS} frontSurface={{ kind: "art", src: v5("scrapbook-open"), rect: turn.dir === 1 ? rightLeaf : leftLeaf }} backSurface={{ kind: "art", src: v5("scrapbook-open"), rect: turn.dir === 1 ? leftLeaf : rightLeaf }} frontScroll={turn.scroll} onDone={landed}
              corner={turn.dir === 1 ? { src: v5("paper-curl"), widthPct: 100, aspect: 511 / 480 } : null} />
          )}
        </div>
      ) : (
        <div className="relative mx-auto w-full max-w-[26rem]" data-book-box style={{ aspectRatio: "3 / 4.1" }} onPointerDown={(e) => { touch.current = e.clientX; }} onPointerUp={(e) => { if (touch.current === null) return; const dx = e.clientX - touch.current; touch.current = null; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); }}>
          <div aria-hidden className="absolute inset-0 rounded-xl" style={{ background: "linear-gradient(135deg,#cdb9ea,#b9a2de 60%,#c5b0e6)", boxShadow: "0 22px 34px -22px rgba(36,29,53,.55), inset 0 0 0 2px rgba(226,188,118,.75)" }} />
          <section aria-label={`Page ${at + 1} of ${total}`} data-page="single" ref={(el) => { if (!turn) singleRef.current = el; }} key={`s${turn && turn.dir === 1 ? turn.to : at}`} className={`absolute inset-[3%] rounded-[4px] bg-[#fffaf2] shadow-[0_6px_18px_-8px_rgba(36,29,53,0.4)] ${pageBox} !p-[6%]`} style={{ backgroundImage: "url(/assets/paper-texture-640.webp)", backgroundSize: "cover", animation: fade }} tabIndex={turn ? -1 : 0}>
            {turn ? (turn.dir === 1 ? pg(turn.to) : pg(at)) : pg(at)}
          </section>
          {turn && (
            <PageLeaf key={`${at}-${turn.dir}`} front={turn.dir === 1 ? pg(at) : pg(turn.to)} back={null} rect={ONE} landingRect={ONE} reverse={turn.dir === -1} fadeOut perspective={1800}
              padPct={6 / 0.94} durationMs={TURN_MS} frontScroll={turn.dir === 1 ? turn.scroll : 0} onDone={landed} />
          )}
        </div>
      )}

      {opened && (
        <div className="mt-6 flex items-center justify-center gap-4" role="group" aria-label="Scrapbook pages">
          <button type="button" onClick={() => go(-1)} disabled={at === 0} className="btn btn-ghost !min-h-11 !px-5 !py-2 text-sm disabled:opacity-40">Previous</button>
          <p className="min-w-[6.5rem] text-center text-sm text-charcoal/80" aria-live="polite">{wide ? `Spread ${(turn ? turn.to : at) + 1} of ${total}` : `Page ${(turn ? turn.to : at) + 1} of ${total}`}</p>
          <button type="button" onClick={() => go(1)} disabled={at === total - 1} className="btn btn-primary !min-h-11 !px-5 !py-2 text-sm disabled:opacity-40">Next</button>
        </div>
      )}
      {opened && (
        <p className="mt-3 text-center text-xs text-charcoal/75">
          <button type="button" onClick={() => { setOpened(false); setI(0); setTurn(null); }} className="underline underline-offset-4">Close the scrapbook</button> · swipe or use the arrow keys
        </p>
      )}
    </div>
  );
}
