"use client";

import Image from "next/image";
import { sfx } from "@/lib/sound";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "@/components/ui/hooks";
import { PageLeaf, type LeafRect } from "./PageLeaf";

/**
 * Closed scrapbook (Asset 27) that opens to real HTML pages.
 * The cover swings open from its spine (CSS perspective, origin left); pages are stacked leaves
 * that turn over the spine one at a time. Prev/Next buttons, keyboard arrows and swipe all work,
 * and page order is derived from a single index so it can never get out of sync.
 */
const BOX: LeafRect = { x: 0, y: 0, w: 100, h: 100 };
type Turn = { dir: 1 | -1; to: number; scroll: number };

export function ScrapbookViewer({ pages, title, subtitle, className = "", sizeClass = "max-w-[460px]", syncPage = null, defaultOpen = false, durationMs = 900, dark = false }: { pages: React.ReactNode[]; title: string; subtitle?: string; className?: string; sizeClass?: string; syncPage?: number | null; defaultOpen?: boolean; durationMs?: number; dark?: boolean }) {
  const reduced = usePrefersReducedMotion();
  const [opened, setOpened] = useState(defaultOpen);
  const [i, setI] = useState(0); // current page index
  const [turn, setTurn] = useState<Turn | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const start = useRef<number | null>(null);
  const keepFocus = useRef(false);
  const n = pages.length;
  /** One turn at a time, committed exactly once when the leaf has landed: rapid taps and keys while a leaf is moving are ignored (no skipped pages). */
  const go = useCallback((d: 1 | -1) => {
    if (turn) return;
    keepFocus.current = !!root.current?.contains(document.activeElement);
    const next = i + d;
    if (next < 0 || next >= n) return;
    sfx("pageTurn");
    if (reduced) { setI(next); return; }
    setTurn({ dir: d, to: next, scroll: pageRef.current?.scrollTop ?? 0 });
  }, [i, n, turn, reduced]);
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

  // The page element is replaced when the page changes; if the reader's focus was in the book, put it back on the new page so arrow keys keep working.
  useEffect(() => { if (keepFocus.current && !turn) { keepFocus.current = false; pageRef.current?.focus({ preventScroll: true }); } }, [i, turn]);

  // Optional scroll-linked page (desktop story track): jumps without a leaf, and only when the scroll-derived page changes.
  useEffect(() => {
    if (opened && syncPage !== null && !turn) setI(Math.max(0, Math.min(n - 1, syncPage)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncPage, opened, n]);

  const dur = reduced ? "0.01s" : "1.05s";
  const ease = "cubic-bezier(0.45, 0.05, 0.2, 1)";
  const shown = turn && turn.dir === 1 ? turn.to : i; // the page underneath: when turning forward it already shows the page being uncovered
  const paper = { backgroundImage: "url(/assets/paper-texture-640.webp)", backgroundSize: "cover" } as const;

  return (
    <div ref={root} className={`mx-auto w-full ${sizeClass} ${className}`} data-book data-turn-state={turn ? (turn.dir === 1 ? "next" : "prev") : "rest"}>
      <div
        className="relative"
        data-book-box
        style={{ aspectRatio: "864 / 1179", perspective: "2000px" }}
        onPointerDown={(e) => { start.current = e.clientX; }}
        onPointerUp={(e) => {
          if (start.current === null || !opened) return;
          const dx = e.clientX - start.current;
          start.current = null;
          if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
        }}
      >
        <div aria-hidden className="absolute -bottom-3 left-[6%] right-[6%] h-6 rounded-[50%] bg-plum/25 blur-xl" />

        {/* back board of the open book */}
        <div aria-hidden className="absolute inset-0 rounded-[10px]" style={{ background: "linear-gradient(135deg,#cdb9ea,#b9a2de 60%,#c5b0e6)", boxShadow: "0 22px 34px -22px rgba(36,29,53,0.55), inset 0 0 0 2px rgba(226,188,118,0.75)", opacity: opened ? 1 : 0, transition: "opacity 0.4s" }} />
        {/* the page (under the cover); a turn plays as a curved two-sided leaf over it (see PageLeaf) */}
        <div className="absolute inset-[2.5%_3%_2.5%_6%]" style={{ opacity: opened ? 1 : 0, transition: opened ? "opacity 0.25s ease 0.15s" : "opacity 0.2s ease 0.7s" }} inert={!opened}>
          <section
            key={`s${shown}`}
            aria-label={`Page ${i + 1} of ${n}`}
            className="absolute inset-0 overflow-hidden rounded-[3px] bg-[#fffaf2] shadow-[0_6px_18px_-8px_rgba(36,29,53,0.4)]"
            style={{ ...paper, animation: reduced && opened ? "book-fade 160ms ease-out both" : undefined }}
          >
            <div ref={pageRef} className="h-full w-full overflow-y-auto p-[7%] no-scrollbar" tabIndex={turn ? -1 : 0}>{turn && turn.dir === 1 ? pages[turn.to] : pages[i]}</div>
            <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-[8%]" style={{ background: "linear-gradient(90deg, rgba(36,29,53,0.22), transparent)" }} />
          </section>
          {turn && (
            <PageLeaf key={`${i}-${turn.dir}`} front={turn.dir === 1 ? pages[i] : pages[turn.to]} back={null} rect={BOX} landingRect={BOX} reverse={turn.dir === -1} fadeOut perspective={1800}
              padPct={7} durationMs={durationMs} frontScroll={turn.dir === 1 ? turn.scroll : 0} onDone={landed} />
          )}
        </div>

        {/* cover (Asset 27): swings open about the spine */}
        <div
          hidden={defaultOpen}
          className="absolute inset-0 z-[40]"
          style={{ transformOrigin: "0% 50%", transform: opened ? "rotateY(-168deg)" : "none", transformStyle: "preserve-3d", pointerEvents: opened ? "none" : "auto", opacity: opened ? 0 : 1, transitionProperty: "transform, opacity", transitionDuration: `${dur}, 0.2s`, transitionTimingFunction: ease, transitionDelay: opened ? "0s, 0.85s" : "0s" }}
        >
          <Image src="/assets/v2/scrapbook-640.webp" alt="" width={640} height={873} sizes="460px" className="h-full w-full" priority={false} />
          {!opened && (
            <div className="absolute inset-x-[16%] top-[30%] text-center">
              <p className="hand text-[clamp(1.1rem,6vw,1.7rem)] leading-tight text-plum/90">{subtitle}</p>
              <h3 className="mt-1 font-heading text-[clamp(1.5rem,8vw,2.4rem)] leading-[1.05] text-plum">{title}</h3>
            </div>
          )}
          <button type="button" onClick={() => { sfx("pageTurn"); setOpened(true); }} className="absolute inset-0 flex items-end justify-center pb-[8%]" aria-label={`Tap to open the scrapbook: ${title}`}>
            <span className="rounded-full bg-plum px-5 py-2.5 text-sm font-medium text-ivory shadow-object">Tap to open</span>
          </button>
        </div>
      </div>

      {opened && (
        <div className="mt-6 flex items-center justify-center gap-4" role="group" aria-label="Scrapbook pages">
          <button type="button" onClick={() => go(-1)} disabled={i === 0} className="btn btn-ghost !min-h-11 !px-5 !py-2 text-sm disabled:opacity-40">Previous</button>
          <p className={`min-w-[5rem] text-center text-sm ${dark ? "text-ivory" : "text-charcoal/80"}`} aria-live="polite">Page {(turn ? turn.to : i) + 1} of {n}</p>
          <button type="button" onClick={() => go(1)} disabled={i === n - 1} className="btn btn-primary !min-h-11 !px-5 !py-2 text-sm disabled:opacity-40">Next</button>
        </div>
      )}
      {opened && (
        <p className={`mt-3 text-center text-xs ${dark ? "text-ivory/90" : "text-charcoal/75"}`}>
          {!defaultOpen && <><button type="button" onClick={() => { setOpened(false); setI(0); setTurn(null); }} className="underline underline-offset-4">Close the scrapbook</button> · </>}swipe or use the arrow keys
        </p>
      )}
    </div>
  );
}
