"use client";

import Image from "next/image";
import { useState } from "react";
import { Sprite } from "@/components/ui/Art";
import { Reveal } from "@/components/ui/Reveal";
import { FilterLink } from "./FilterLink";

interface Memory {
  caption: string;
  text: string;
  sprite: string;
}

interface ScrapPage {
  title: string;
  hand: string;
  memories: [Memory, Memory];
  note?: string;
}

const PAGES: ScrapPage[] = [
  {
    title: "The first chapter",
    hand: "where it all began",
    memories: [
      { caption: "Monsoon walk", text: "We shared one umbrella and two cups of chai, and neither of us wanted the rain to stop.", sprite: "el-flower-lavender" },
      { caption: "Road trip", text: "The playlist broke at kilometre ten. We sang the rest of the way ourselves.", sprite: "el-star-gold" },
    ],
  },
  {
    title: "Little things",
    hand: "the ones we kept",
    memories: [
      { caption: "Late night talks", text: "Four hours on the phone about nothing. It was the best conversation of the year.", sprite: "el-heart-pink" },
      { caption: "Festival evening", text: "Matching outfits by accident, and a photo we still laugh at.", sprite: "el-bow-peach" },
    ],
    note: "Psst. You still owe me a rematch.",
  },
  {
    title: "Today",
    hand: "and every day after",
    memories: [
      { caption: "Just us", text: "No occasion, no plan. Just a reminder that you are my favourite part of ordinary days.", sprite: "el-flower-daisy" },
      { caption: "Next time", text: "Wherever we go next, save me the window seat.", sprite: "el-cloud" },
    ],
  },
];

export function MemoryWorld() {
  const [page, setPage] = useState(0);
  const [turning, setTurning] = useState<"next" | "prev" | null>(null);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [noteOpen, setNoteOpen] = useState(false);

  const go = (dir: 1 | -1) => {
    const n = page + dir;
    if (n < 0 || n >= PAGES.length || turning) return;
    setTurning(dir === 1 ? "next" : "prev");
    window.setTimeout(() => {
      setPage(n);
      setNoteOpen(false);
      setTurning(null);
    }, 420);
  };
  const p = PAGES[page]!;

  return (
    <section id="memories" aria-labelledby="memory-title" className="relative overflow-hidden px-5 py-20 sm:px-8 sm:py-28">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{ backgroundImage: "url(/assets/paper-texture-640.webp)", backgroundSize: "420px" }}
      />
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ivory via-transparent to-ivory" />

      <div className="relative mx-auto grid max-w-7xl items-center gap-14 lg:grid-cols-[0.8fr_1.2fr]">
        <Reveal>
          <p className="text-[0.78rem] font-medium uppercase tracking-[0.22em] text-plum/70">Memory World</p>
          <h2 id="memory-title" className="mt-3 text-4xl font-medium leading-[1.04] text-midnight sm:text-5xl lg:text-[3.3rem]">
            Little moments. <em className="italic text-plum">Memories forever.</em>
          </h2>
          <p className="hand mt-5 text-[1.7rem] leading-snug text-plum">a scrapbook, but it opens when you touch it.</p>
          <p className="mt-4 max-w-md text-charcoal/75">
            Photographs, memory cards, hidden notes and a handwritten letter, laid out like a page you can turn.
          </p>
          <div className="mt-8">
            <FilterLink occasion="friendship" className="btn btn-primary">
              Create a Memory Experience
            </FilterLink>
          </div>
        </Reveal>

        <div className="relative mx-auto w-full max-w-2xl">
          {/* Printed scene, pinned behind the scrapbook */}
          <div className="relative -rotate-2 rounded-sm bg-ivory p-2.5 pb-8 shadow-object sm:p-3 sm:pb-10 lg:w-[78%]">
            <span aria-hidden className="absolute -top-3 left-1/2 h-6 w-24 -translate-x-1/2 rotate-1 bg-peach/70" />
            <div className="relative aspect-[4/3] overflow-hidden">
              <Image
                src="/assets/world-memory.webp"
                alt="An open scrapbook with instant photo frames and a pink envelope"
                fill
                sizes="(min-width:1024px) 480px, 80vw"
                className="object-cover"
              />
            </div>
          </div>

          {/* Interactive scrapbook page */}
          <div className="relative -mt-14 ml-auto w-[92%] sm:-mt-20 sm:w-[78%] lg:-mt-28">
            <div
              className="relative rotate-[1.6deg] rounded-md p-4 shadow-object sm:p-6"
              style={{
                backgroundImage: "url(/assets/paper-texture-640.webp)",
                backgroundSize: "cover",
                transformOrigin: "left center",
                perspective: 1200,
              }}
            >
              <div
                style={{
                  transformOrigin: "left center",
                  transform: turning === "next" ? "rotateY(-14deg) translateX(-6px)" : turning === "prev" ? "rotateY(10deg)" : "none",
                  opacity: turning ? 0.15 : 1,
                  transition: "transform .42s var(--ease-soft), opacity .42s",
                }}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="font-heading text-xl text-plum">{p.title}</h3>
                  <span className="hand text-xl text-charcoal/70">{p.hand}</span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4">
                  {p.memories.map((m, i) => {
                    const key = `${page}-${i}`;
                    const open = !!revealed[key];
                    return (
                      <div key={key} className="relative" style={{ transform: `rotate(${i === 0 ? -2 : 2.5}deg)` }}>
                        <button
                          type="button"
                          onClick={() => setRevealed((r) => ({ ...r, [key]: !r[key] }))}
                          aria-pressed={open}
                          aria-label={`${m.caption}: ${open ? "hide" : "reveal"} the memory`}
                          className="group block w-full rounded-sm bg-ivory p-2 pb-3 text-left shadow-soft transition-transform duration-300 hover:-translate-y-0.5 active:scale-[0.98]"
                        >
                          <span className="relative block aspect-[4/5] overflow-hidden rounded-[2px] bg-gradient-to-br from-blush to-lavender">
                            {!open ? (
                              <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-plum/70">
                                <Sprite name={m.sprite} sizes="64px" className="h-auto w-12 opacity-90" />
                                <span className="px-2 text-center text-[0.7rem] font-medium uppercase tracking-[0.14em]">Sample photo</span>
                                <span className="text-xs">Tap to reveal</span>
                              </span>
                            ) : (
                              <span className="absolute inset-0 flex items-center p-3 text-[0.78rem] leading-snug text-midnight sm:text-[0.86rem]" style={{ animation: "pop-in .45s var(--ease-soft) both" }}>
                                {m.text}
                              </span>
                            )}
                          </span>
                          <span className="hand mt-2 block text-lg leading-none text-plum">{m.caption}</span>
                        </button>
                        <span aria-hidden className="absolute -top-2 left-1/2 h-4 w-12 -translate-x-1/2 -rotate-2 bg-lavender/80" />
                      </div>
                    );
                  })}
                </div>

                {p.note && (
                  <div className="mt-5">
                    <button
                      type="button"
                      onClick={() => setNoteOpen((v) => !v)}
                      aria-expanded={noteOpen}
                      className="group relative flex w-full items-center gap-3 rounded-md border border-dashed border-plum/30 bg-blush/50 px-4 py-3 text-left transition-colors hover:bg-blush/80"
                    >
                      <Sprite name="el-envelope-mini" sizes="48px" className="h-auto w-9" />
                      <span className="flex-1">
                        <span className="block text-[0.7rem] font-medium uppercase tracking-[0.14em] text-plum/70">
                          {noteOpen ? "Hidden note" : "A folded note"}
                        </span>
                        <span className={`hand block text-xl leading-tight ${noteOpen ? "text-midnight" : "text-charcoal/55"}`}>
                          {noteOpen ? p.note : "Tap to unfold"}
                        </span>
                      </span>
                    </button>
                  </div>
                )}

                <div className="mt-5 flex items-center justify-between">
                  <button type="button" onClick={() => go(-1)} disabled={page === 0 || !!turning} className="btn btn-ghost !min-h-10 !px-4 !py-1.5 text-sm disabled:opacity-40">
                    Previous
                  </button>
                  <span className="text-xs text-charcoal/60" aria-live="polite">
                    Page {page + 1} of {PAGES.length} · sample
                  </span>
                  <button type="button" onClick={() => go(1)} disabled={page === PAGES.length - 1 || !!turning} className="btn btn-primary !min-h-10 !px-4 !py-1.5 text-sm disabled:opacity-40">
                    Turn page
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
