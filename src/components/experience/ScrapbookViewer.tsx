"use client";

import Image from "next/image";
import { sfx } from "@/lib/sound";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "@/components/ui/hooks";

/**
 * Closed scrapbook (Asset 27) that opens to real HTML pages.
 * The cover swings open from its spine (CSS perspective, origin left); pages are stacked leaves
 * that turn over the spine one at a time. Prev/Next buttons, keyboard arrows and swipe all work,
 * and page order is derived from a single index so it can never get out of sync.
 */
export function ScrapbookViewer({ pages, title, subtitle, className = "", sizeClass = "max-w-[460px]", syncPage = null }: { pages: React.ReactNode[]; title: string; subtitle?: string; className?: string; sizeClass?: string; syncPage?: number | null }) {
  const reduced = usePrefersReducedMotion();
  const [opened, setOpened] = useState(false);
  const [i, setI] = useState(0); // current page index
  const root = useRef<HTMLDivElement>(null);
  const start = useRef<number | null>(null);
  const n = pages.length;
  const go = useCallback((d: number) => { sfx("pageTurn"); setI((v) => Math.max(0, Math.min(n - 1, v + d))); }, [n]);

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

  // Optional scroll-linked page (desktop story track). Only fires when the scroll-derived page changes, so manual buttons and swipes still work.
  useEffect(() => {
    if (opened && syncPage !== null) setI(Math.max(0, Math.min(n - 1, syncPage)));
  }, [syncPage, opened, n]);

  const dur = reduced ? "0.01s" : "1.05s";
  const ease = "cubic-bezier(0.45, 0.05, 0.2, 1)";

  return (
    <div ref={root} className={`mx-auto w-full ${sizeClass} ${className}`}>
      <div
        className="relative"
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
        {/* the pages (under the cover) */}
        <div className="absolute inset-[2.5%_3%_2.5%_6%] overflow-visible" style={{ transformStyle: "preserve-3d", opacity: opened ? 1 : 0, transition: opened ? "opacity 0.25s ease 0.15s" : "opacity 0.2s ease 0.7s" }} inert={!opened}>
          {pages.map((pg, k) => {
            const turned = k < i;
            const nearTurn = k === i - 1;
            return (
              <section
                key={k}
                aria-hidden={k !== i}
                aria-label={`Page ${k + 1} of ${n}`}
                className="absolute inset-0 overflow-hidden rounded-[3px] bg-[#fffaf2] shadow-[0_6px_18px_-8px_rgba(36,29,53,0.4)]"
                style={{
                  zIndex: turned ? k : n - k + 10,
                  transformOrigin: "0% 50%",
                  transform: turned ? "rotateY(-172deg)" : "rotateY(0deg)",
                  opacity: turned && !nearTurn ? 0 : 1,
                  visibility: k > i + 1 ? "hidden" : "visible",
                  transition: `transform ${dur} ${ease}, opacity 0.3s ${turned ? "0.75s" : "0s"}`,
                  backgroundImage: "url(/assets/paper-texture-640.webp)",
                  backgroundSize: "cover",
                  backfaceVisibility: "hidden",
                  pointerEvents: k === i ? "auto" : "none",
                }}
              >
                <div className="h-full w-full overflow-y-auto p-[7%] no-scrollbar" tabIndex={k === i ? 0 : -1}>{pg}</div>
                {/* turning shade: darkens as the leaf lifts and swings over */}
                <span aria-hidden className="pointer-events-none absolute inset-0" style={{ background: "linear-gradient(90deg, rgba(36,29,53,0.5), rgba(36,29,53,0.05))", opacity: turned ? 1 : 0, transition: `opacity ${dur} ${ease}` }} />
                {/* page-edge shadow that changes while turning */}
                <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-[8%]" style={{ background: "linear-gradient(90deg, rgba(36,29,53,0.22), transparent)" }} />
              </section>
            );
          })}
        </div>

        {/* cover (Asset 27): swings open about the spine */}
        <div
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
          <button type="button" onClick={() => setOpened(true)} className="absolute inset-0 flex items-end justify-center pb-[8%]" aria-label={`Tap to open the scrapbook: ${title}`}>
            <span className="rounded-full bg-plum px-5 py-2.5 text-sm font-medium text-ivory shadow-object">Tap to open</span>
          </button>
        </div>
      </div>

      {opened && (
        <div className="mt-6 flex items-center justify-center gap-4" role="group" aria-label="Scrapbook pages">
          <button type="button" onClick={() => go(-1)} disabled={i === 0} className="btn btn-ghost !min-h-11 !px-5 !py-2 text-sm disabled:opacity-40">Previous</button>
          <p className="min-w-[5rem] text-center text-sm text-charcoal/80" aria-live="polite">Page {i + 1} of {n}</p>
          <button type="button" onClick={() => go(1)} disabled={i === n - 1} className="btn btn-primary !min-h-11 !px-5 !py-2 text-sm disabled:opacity-40">Next</button>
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
