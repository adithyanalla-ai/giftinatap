"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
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
            <p className="text-[0.78rem] font-medium uppercase tracking-[0.22em] text-plum/70">Choose the moment</p>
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

          <ul className="mx-auto mt-6 grid max-w-5xl grid-cols-3 gap-x-2 gap-y-8 sm:gap-x-4 md:grid-cols-6">
            {OCCASIONS.map((o, i) => {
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
                    <span className="mt-1 hidden max-w-[11rem] text-center text-xs leading-snug text-charcoal/60 md:block">
                      {o.line}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* SECTION 04 — THE GIFT WEBSITE COLLECTION */}
      <section id="collection" aria-labelledby="collection-title" className="relative px-5 pb-20 pt-14 sm:px-8 sm:pb-28 sm:pt-20">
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
                <svg viewBox="0 0 20 20" className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-plum/60" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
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

          <p className="mt-6 text-sm text-charcoal/65" role="status" aria-live="polite">
            {festivalFallback
              ? "We don't have a festival-specific design yet. These traditional and party designs suit festive gatherings best."
              : `${shown.length} ${shown.length === 1 ? "experience" : "experiences"}${
                  filter !== "all" ? ` for ${OCCASIONS.find((o) => o.id === filter)?.label.toLowerCase()}` : ""
                }${q ? ` matching “${query.trim()}”` : ""}`}
          </p>

          {shown.length === 0 ? (
            <div className="mt-10 rounded-3xl border border-dashed border-plum/25 px-6 py-14 text-center">
              <p className="font-heading text-2xl text-plum">Nothing matches just yet.</p>
              <p className="mt-2 text-charcoal/70">Try another word, or browse every experience.</p>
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
            <ul className="mt-8 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map((t, i) => (
                <li key={t.id} className={`${shown.length > 3 && i % 3 === 1 ? "lg:mt-14" : ""}`}>
                  <TemplateCard template={t} index={i} />
                </li>
              ))}
            </ul>
          )}
          {siteConfig.pricing && (
            <p className="mt-10 text-center text-sm text-charcoal/70">{siteConfig.pricing.label}</p>
          )}
        </div>
      </section>
    </>
  );
}

function TemplateCard({ template: t, index }: { template: TemplateMeta; index: number }) {
  return (
    <article className="group flex h-full flex-col">
      <Link
        href={`/preview/${t.slug}`}
        tabIndex={-1}
        aria-hidden
        className="relative block overflow-hidden rounded-[2rem] shadow-soft transition-transform duration-500 [transition-timing-function:var(--ease-soft)] group-hover:-translate-y-1.5"
        style={{ background: t.coverBg, aspectRatio: "5 / 4" }}
      >
        {t.coverFit === "cover" ? (
          <Image
            src={t.cover}
            alt={t.coverAlt}
            fill
            sizes="(min-width:1024px) 400px, (min-width:640px) 46vw, 92vw"
            className="object-cover transition-transform duration-[1200ms] group-hover:scale-105"
            loading={index < 2 ? "eager" : "lazy"}
          />
        ) : (
          <Image
            src={t.cover}
            alt={t.coverAlt}
            fill
            sizes="(min-width:1024px) 400px, (min-width:640px) 46vw, 92vw"
            className="object-contain p-8 drop-shadow-[0_24px_20px_rgba(107,54,87,0.25)] transition-transform duration-700 group-hover:scale-105"
          />
        )}
        <span className="absolute left-4 top-4 rounded-full bg-ivory/90 px-3 py-1 text-[0.72rem] font-medium uppercase tracking-[0.14em] text-plum">
          {t.occasionLabel}
        </span>
        <span className="absolute bottom-3 right-4 rounded-full bg-midnight/70 px-3 py-1 text-[0.68rem] tracking-wide text-ivory">
          Illustrative cover
        </span>
      </Link>
      <div className="mt-5 flex flex-1 flex-col">
        <h3 className="text-[1.7rem] font-medium leading-tight text-midnight">{t.name}</h3>
        <p className="mt-2 flex-1 text-[0.95rem] leading-relaxed text-charcoal/75">{t.blurb}</p>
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
