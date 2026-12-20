"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { DevicePhone } from "@/components/gallery/DevicePhone";
import { QuickPreview } from "@/components/gallery/QuickPreview";
import { usePrefersReducedMotion } from "@/components/ui/hooks";
import { Art } from "@/components/ui/Art";
import { Reveal } from "@/components/ui/Reveal";
import { siteConfig } from "@/lib/site-config";
import {
  FESTIVAL_FALLBACK,
  OCCASIONS,
  TEMPLATES,
  getTemplate,
  templatesFor,
} from "@/lib/templates/registry";
import type { OccasionId, TemplateMeta } from "@/lib/templates/types";

type Filter = OccasionId | "all";

const TILTS = ["-3deg", "2.5deg", "-2deg", "3deg", "-2.5deg", "2deg"];

export function Boutique() {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const reduced = usePrefersReducedMotion();
  const [quick, setQuick] = useState<TemplateMeta | null>(null);
  const origin = useRef<{ btn: HTMLElement; y: number } | null>(null);
  const openQuick = (t: TemplateMeta, btn: HTMLElement) => {
    origin.current = { btn, y: window.scrollY };
    setQuick(t);
  };
  const closeQuick = useCallback(() => {
    setQuick(null);
    const o = origin.current;
    // Restore exactly where the visitor was and return focus to the originating control.
    requestAnimationFrame(() => {
      if (o) {
        window.scrollTo({ top: o.y, behavior: "instant" as ScrollBehavior });
        o.btn.focus({ preventScroll: true });
      }
    });
  }, []);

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

          <ul className="mx-auto mt-6 grid max-w-6xl grid-cols-3 gap-x-2 gap-y-8 sm:grid-cols-5 sm:gap-x-4 lg:grid-cols-9">
            {OCCASIONS.filter((o) => templatesFor(o.id).length > 0).map((o, i) => {
              const active = filter === o.id;
              return (
                <li key={o.id} className="flex justify-center">
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => select(o.id)}
                    style={{ ["--tilt" as string]: TILTS[i % TILTS.length] }}
                    className="occ-btn group relative flex w-full max-w-[11rem] flex-col items-center rounded-3xl px-1 pb-2 pt-2 outline-offset-4"
                  >
                    <span className="relative block aspect-square w-[88%]">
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
                        <Art
                          asset={o.asset}
                          alt=""
                          sizes="(min-width:1024px) 170px, 30vw"
                          className="h-full w-full object-contain drop-shadow-[0_16px_14px_rgba(107,54,87,0.22)]"
                        />
                      </span>
                    </span>
                    {/* contact shadow on the “shelf” */}
                    <span
                      aria-hidden
                      className="mt-1 block h-2 w-[56%] rounded-[50%] bg-plum/20 blur-[5px] transition-all duration-500 group-hover:w-[44%] group-hover:opacity-60"
                    />
                    <span
                      className={`mt-3 rounded-full px-3 py-1 text-[0.9rem] font-medium transition-colors ${
                        active ? "bg-plum text-ivory" : "text-charcoal/80 group-hover:text-plum"
                      }`}
                    >
                      {o.label}
                    </span>
                    <span className="mt-1 hidden max-w-[11rem] text-center text-xs leading-snug text-charcoal/75 md:block">
                      {o.line}
                    </span>
                    <span className="mt-1 text-[0.72rem] font-medium tracking-wide text-plum/85">
                      {`${templatesFor(o.id).length} ${templatesFor(o.id).length === 1 ? "experience" : "experiences"}`}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* SECTION 04 — THE GIFT WEBSITE COLLECTION */}
      <section id="collection" aria-labelledby="collection-title" className="relative px-5 pb-16 pt-12 sm:px-8 sm:pb-20 sm:pt-16">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-full"
          style={{ background: "linear-gradient(180deg, rgba(220,211,245,0.0), rgba(220,211,245,0.28) 18%, rgba(246,217,227,0.22) 70%, rgba(255,248,240,0))" }}
        />
        <div className="relative mx-auto max-w-7xl">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <Reveal className="max-w-2xl">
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
                    <TemplateCard template={t} index={i} onQuick={(btn) => openQuick(t, btn)} />
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          )}
          {siteConfig.pricing && (
            <p className="mt-10 text-center text-sm text-charcoal/80">{siteConfig.pricing.label}</p>
          )}
        </div>
        <QuickPreview template={quick} onClose={closeQuick} />
      </section>
    </>
  );
}

function TemplateCard({ template: t, index, onQuick }: { template: TemplateMeta; index: number; onQuick: (btn: HTMLElement) => void }) {
  const [hot, setHot] = useState(false);
  const [playing, setPlaying] = useState(false);
  const play = useCallback(() => { window.dispatchEvent(new CustomEvent("giat:film", { detail: t.slug })); setPlaying(true); }, [t.slug]);
  const stop = useCallback(() => setPlaying(false), []);
  // Only one animated preview plays at a time.
  useEffect(() => {
    const h = (e: Event) => { if ((e as CustomEvent).detail !== t.slug) setPlaying(false); };
    window.addEventListener("giat:film", h);
    return () => window.removeEventListener("giat:film", h);
  }, [t.slug]);
  return (
    <article
      className="group flex h-full flex-col"
      onPointerEnter={(e) => { if (e.pointerType === "mouse") { setHot(true); play(); } }}
      onPointerLeave={(e) => { setHot(false); if (e.pointerType === "mouse") stop(); }}
      onFocusCapture={() => setHot(true)}
      onBlurCapture={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setHot(false); }}
    >
      <div
        className="relative overflow-hidden rounded-[2rem] px-4 pb-6 pt-8 shadow-soft"
        style={{ background: `radial-gradient(90% 70% at 50% 28%, #fffaf3 0%, ${t.coverBg} 78%)` }}
      >
        <div className={`transition-transform duration-700 [transition-timing-function:var(--ease-soft)] ${hot ? "-translate-y-2 [transform:perspective(900px)_rotateX(3deg)_rotateY(-4deg)_translateY(-8px)]" : ""}`}>
          <DevicePhone slug={t.slug} name={t.name} shots={t.previewShots} playing={playing} onPlay={play} onStop={stop} priority={index < 3} />
        </div>
        <p className="mt-5 text-center text-[0.72rem] font-medium uppercase tracking-[0.2em] text-plum/75">{t.occasionLabel}</p>
        <button
          type="button"
          onClick={(e) => onQuick(e.currentTarget)}
          className="absolute right-3 top-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-ivory/95 px-4 text-sm font-medium text-plum shadow-soft transition-transform active:scale-95"
          aria-haspopup="dialog"
        >
          <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><rect x="6" y="2.5" width="8" height="15" rx="2" /><path d="M9 15h2" /></svg>
          Quick Preview
          <span className="sr-only"> of {t.name}</span>
        </button>
      </div>
      <div className="mt-5 flex flex-1 flex-col px-1">
        <h3 className="text-[1.65rem] font-medium leading-tight text-midnight">{t.name}</h3>
        <p className="mt-2 text-[0.95rem] leading-relaxed text-charcoal/75">{t.blurb}</p>
        <p className="mt-3 flex-1 text-[0.8rem] leading-relaxed text-plum/80">{t.features.join("  ·  ")}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href={`/preview/${t.slug}`} className="btn btn-ghost !min-h-11 !px-5 !py-2 text-sm">
            Preview Experience
            <span className="sr-only"> of {t.name}</span>
          </Link>
          <Link href={`/create/${t.id}`} className="btn btn-primary !min-h-11 !px-5 !py-2 text-sm">
            Make It Yours
            <span className="sr-only">: {t.name}</span>
          </Link>
        </div>
      </div>
    </article>
  );
}

export { TEMPLATES };
