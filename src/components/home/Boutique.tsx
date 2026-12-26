"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { GiftCard } from "@/components/catalog/GiftCard";
import { usePrefersReducedMotion } from "@/components/ui/hooks";
import { Art } from "@/components/ui/Art";
import { Reveal } from "@/components/ui/Reveal";
import {
  FESTIVAL_FALLBACK,
  OCCASIONS,
  TEMPLATES,
  getTemplate,
  templatesFor,
} from "@/lib/templates/registry";
import { PACKS } from "@/lib/catalog/packs";
import type { OccasionId, TemplateMeta } from "@/lib/templates/types";

type Filter = OccasionId | "all";

const TILTS = ["-3deg", "2.5deg", "-2deg", "3deg", "-2.5deg", "2deg"];

/**
 * Optical size balance for the occasion artwork. The approved images have very
 * different visible bounds inside their square canvases (rings fill ~58% of the
 * height, the apology bear ~97%), so each gets a small display-only scale that
 * brings its visible area to a common size. Source files are not modified.
 * Measured as 0.8 / sqrt(visibleWidth * visibleHeight), clamped to 0.84-1.16.
 */
const OCCASION_SCALE: Partial<Record<OccasionId, number>> = {
  birthday: 1.1,
  proposal: 0.92,
  wedding: 1.16,
  love: 1.1,
  anniversary: 0.92,
  friendship: 0.97,
  apology: 0.86,
  memories: 0.86,
  festival: 1.14,
};

export function Boutique() {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const reduced = usePrefersReducedMotion();
  useEffect(() => {
    const onFilter = (e: Event) => {
      const detail = (e as CustomEvent<Filter>).detail;
      setQuery("");
      setFilter(detail);
    };
    window.addEventListener("giat:filter", onFilter);
    return () => window.removeEventListener("giat:filter", onFilter);
  }, []);

  const q = query.trim().toLowerCase();
  const direct = useMemo(() => templatesFor(filter), [filter]);
  const festivalFallback = filter === "festival" && direct.length === 0;
  const base: TemplateMeta[] = festivalFallback
    ? FESTIVAL_FALLBACK.map((id) => getTemplate(id)).filter((t): t is TemplateMeta => !!t)
    : direct;
  const shown = useMemo(
    () =>
      !q
        ? base
        : base.filter((t) =>
            [t.name, t.occasionLabel, t.blurb, ...t.keywords].join(" ").toLowerCase().includes(q),
          ),
    [base, q],
  );

  const visibleOccasions = useMemo(() => OCCASIONS.filter((o) => templatesFor(o.id).length > 0), []);
  const select = (f: Filter) => setFilter((cur) => (cur === f && f !== "all" ? "all" : f));

  return (
    <>
      {/* SECTION 03 — CHOOSE THE MOMENT */}
      <section id="occasions" aria-labelledby="occasions-title" className="relative px-5 pb-8 pt-16 sm:px-8 sm:pt-24">
        <div className="mx-auto max-w-6xl">
          <Reveal className="mx-auto max-w-2xl text-center">
            <p className="text-[0.78rem] font-medium uppercase tracking-[0.22em] text-plum/85">Choose the moment</p>
            <h2 id="occasions-title" className="mt-3 text-4xl font-medium leading-[1.05] text-midnight sm:text-5xl">
              Every moment deserves a little <em className="italic text-plum">magic.</em>
            </h2>
          </Reveal>

          <div className="mt-8 flex justify-center">
            <button
              type="button"
              aria-pressed={filter === "all"}
              onClick={() => setFilter("all")}
              className={`btn !min-h-11 !px-6 !py-2 text-sm ${
                filter === "all" ? "btn-primary" : "btn-ghost"
              }`}
            >
              All Gifts
            </button>
          </div>

          <ul
            className="mx-auto mt-8 flex max-w-6xl flex-wrap justify-center gap-y-6 sm:gap-y-8"
            style={{ ["--occ-n" as string]: visibleOccasions.length }}
          >
            {visibleOccasions.map((o, i) => {
              const active = filter === o.id;
              const count = templatesFor(o.id).length;
              return (
                <li key={o.id} className="occ-cell flex min-w-0 basis-1/3 justify-center px-1 sm:basis-1/4 sm:px-2">
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => select(o.id)}
                    style={{ ["--tilt" as string]: TILTS[i % TILTS.length] }}
                    className="occ-btn group relative flex w-full min-w-0 max-w-[10.5rem] flex-col items-center justify-start self-stretch rounded-3xl px-1 pb-3 pt-2 outline-offset-4"
                  >
                    <span className="relative block aspect-square w-[84%] shrink-0">
                      {/* champagne halo for the selected object */}
                      <span
                        aria-hidden
                        className="absolute inset-[-6%] rounded-full transition-all duration-500"
                        style={{
                          background:
                            "radial-gradient(closest-side, rgba(226,188,118,0.6), rgba(226,188,118,0) 72%)",
                          opacity: active ? 1 : 0,
                          transform: active ? "scale(1.05)" : "scale(0.7)",
                        }}
                      />
                      <span className="occ-object absolute inset-0 block">
                        <span
                          className="absolute inset-0 block"
                          style={{ transform: `scale(${OCCASION_SCALE[o.id] ?? 1})` }}
                        >
                          <Art
                            asset={o.asset}
                            alt=""
                            sizes="(min-width:1024px) 150px, 40vw"
                            className="h-full w-full object-contain drop-shadow-[0_16px_14px_rgba(107,54,87,0.22)]"
                          />
                        </span>
                      </span>
                    </span>
                    {/* contact shadow on the “shelf” */}
                    <span
                      aria-hidden
                      className="mt-1 block h-2 w-[56%] shrink-0 rounded-[50%] bg-plum/20 blur-[5px] transition-all duration-500 group-hover:w-[44%] group-hover:opacity-60"
                    />
                    <span
                      className={`mt-3 shrink-0 rounded-full px-2 py-1 text-[0.9rem] sm:px-3 font-medium leading-tight transition-colors ${
                        active ? "bg-plum text-ivory" : "text-charcoal/80 group-hover:text-plum"
                      }`}
                    >
                      {o.label}
                    </span>
                    {/* fixed three-line description slot keeps every title and count on shared baselines */}
                    <span className="mt-1.5 block min-h-[3.9em] flex-1 text-center text-xs leading-[1.3] text-charcoal/75 [text-wrap:balance]">
                      {o.line}
                    </span>
                    <span className="mt-1 shrink-0 whitespace-nowrap text-[0.7rem] font-medium tracking-normal text-plum/85 sm:text-[0.72rem] sm:tracking-wide">
                      {`${count} ${count === 1 ? "experience" : "experiences"}`}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* SECTION 04 — THE GIFT WEBSITE COLLECTION */}
      <section id="collection" aria-labelledby="collection-title" className="relative px-5 pb-6 pt-10 sm:px-8 sm:pb-8 sm:pt-14">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-full"
          style={{ background: "linear-gradient(180deg, rgba(220,211,245,0.0), rgba(220,211,245,0.28) 18%, rgba(246,217,227,0.22) 70%, rgba(255,248,240,0))" }}
        />
        <div className="relative mx-auto max-w-7xl">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <Reveal className="max-w-2xl">
              <CollectionTabs current="gifts" />
              <h2 id="collection-title" className="text-4xl font-medium leading-[1.05] text-midnight sm:text-5xl lg:text-[3.4rem]">
                Find the surprise that feels like <em className="italic text-plum">them.</em>
              </h2>
              <p className="mt-4 text-base text-charcoal/75 sm:text-lg">
                Explore our interactive experiences before making one your own.
              </p>
            </Reveal>

            <div className="w-full lg:max-w-xs">
              <label htmlFor="gift-search" className="sr-only">
                Search experiences
              </label>
              <div className="relative">
                <svg viewBox="0 0 20 20" className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-plum/85" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                  <circle cx="9" cy="9" r="5.5" />
                  <path d="M13.5 13.5L17 17" />
                </svg>
                <input
                  id="gift-search"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search: wedding, balloons, letter…"
                  autoComplete="off"
                  className="h-12 w-full rounded-full border border-plum/20 bg-ivory pl-10 pr-4 text-sm text-charcoal placeholder:text-charcoal/45 focus:border-plum focus:outline-none"
                />
              </div>
            </div>
          </div>

          <p className="mt-6 text-sm text-charcoal/75" role="status" aria-live="polite">
            {festivalFallback
              ? "We don't have a festival-specific design yet. These traditional and party designs suit festive gatherings best."
              : `${shown.length} ${shown.length === 1 ? "experience" : "experiences"}${
                  filter !== "all" ? ` for ${OCCASIONS.find((o) => o.id === filter)?.label.toLowerCase()}` : ""
                }${q ? ` matching “${query.trim()}”` : ""}`}
          </p>

          {shown.length === 0 ? (
            <div className="mt-10 rounded-3xl border border-dashed border-plum/25 px-6 py-14 text-center">
              <p className="font-heading text-2xl text-plum">Nothing matches just yet.</p>
              <p className="mt-2 text-charcoal/80">Try another word, or browse every experience.</p>
              <button
                type="button"
                className="btn btn-primary mt-6"
                onClick={() => {
                  setQuery("");
                  setFilter("all");
                }}
              >
                Show all gifts
              </button>
            </div>
          ) : (
            <ul className="mt-8 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              <AnimatePresence mode="popLayout" initial={false}>
                {shown.map((t, i) => (
                  <motion.li
                    key={t.id}
                    layout={!reduced}
                    initial={reduced ? false : { opacity: 0, y: 24, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={reduced ? undefined : { opacity: 0, scale: 0.96 }}
                    transition={{ type: "spring", stiffness: 260, damping: 28, delay: reduced ? 0 : i * 0.04 }}
                  >
                    <GiftCard template={t} priority={i < 3} />
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          )}
        </div>
      </section>
    </>
  );
}

export { TEMPLATES };

/** Clear route into both product categories (gift packs are reachable without scrolling through every gift). */
export function CollectionTabs({ current }: { current: "gifts" | "packs" }) {
  const base = "inline-flex min-h-11 items-center rounded-full px-5 text-sm font-medium transition-colors";
  return (
    <nav aria-label="Gift collections" className="mb-5 inline-flex gap-1 rounded-full border border-plum/15 bg-ivory p-1">
      <a href="#collection" aria-current={current === "gifts" ? "true" : undefined} className={`${base} ${current === "gifts" ? "bg-plum text-ivory" : "text-plum hover:bg-plum/5"}`}>Individual Gifts <span className="ml-1.5 text-xs opacity-80">{TEMPLATES.length}</span></a>
      <a href="#packs" aria-current={current === "packs" ? "true" : undefined} className={`${base} ${current === "packs" ? "bg-plum text-ivory" : "text-plum hover:bg-plum/5"}`}>Gift Packs <span className="ml-1.5 text-xs opacity-80">{PACKS.length}</span></a>
    </nav>
  );
}
