"use client";

import Image from "next/image";
import { useState } from "react";
import { Sprite } from "@/components/ui/Art";
import { Reveal } from "@/components/ui/Reveal";
import { useScrollParallax } from "@/components/ui/hooks";
import { FilterLink } from "./FilterLink";
import { getTemplate } from "@/lib/templates/registry";
import { formatLongDate, formatTime, formatWeekday, parseSchedule } from "@/lib/format";

const POSSIBILITIES = ["Couple names", "Event dates", "Venue", "Wedding schedule", "Photographs", "RSVP, when configured", "Personalised messages"];

const PETALS = [
  { l: 6, s: 26, d: "0s", t: "15s", sw: 50, sprite: "el-flower-pink" },
  { l: 22, s: 20, d: "-6s", t: "18s", sw: -40, sprite: "el-leaf" },
  { l: 41, s: 24, d: "-11s", t: "16s", sw: 60, sprite: "el-flower-pink" },
  { l: 58, s: 18, d: "-3s", t: "19s", sw: -50, sprite: "el-leaf" },
  { l: 74, s: 26, d: "-8s", t: "17s", sw: 45, sprite: "el-flower-daisy" },
  { l: 90, s: 20, d: "-13s", t: "20s", sw: -35, sprite: "el-flower-pink" },
];

export function WeddingWorld() {
  const parRef = useScrollParallax<HTMLElement>(0.16);
  const [open, setOpen] = useState(false);
  const t = getTemplate("royal-vows")!;
  const c = t.sample;
  const schedule = parseSchedule(c.extras.schedule ?? "");

  return (
    <section
      id="wedding"
      ref={parRef}
      aria-labelledby="wedding-title"
      className="relative overflow-hidden"
      style={{ background: "linear-gradient(180deg,#fff8f0,#f7e8d4 50%,#fff8f0)" }}
    >
      {/* Cinematic backdrop: slow movement + depth */}
      <div className="relative aspect-[4/3] w-full overflow-hidden lg:absolute lg:inset-0 lg:aspect-auto">
        <div className="absolute inset-0" style={{ transform: "translate3d(0, calc(var(--py, 0) * -1px), 0) scale(1.12)", willChange: "transform" }}>
          <Image
            src="/assets/world-wedding.webp"
            alt="A golden Indian wedding pavilion at sunset with flowers and lanterns"
            fill
            sizes="100vw"
            className="ken object-cover"
          />
        </div>
        <div aria-hidden className="absolute inset-0 hidden lg:block" style={{ background: "linear-gradient(90deg, rgba(255,248,240,0.96) 0%, rgba(255,248,240,0.86) 34%, rgba(255,248,240,0.15) 64%, rgba(255,248,240,0) 100%)" }} />
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-ivory to-transparent lg:hidden" />
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          {PETALS.map((p, i) => (
            <span
              key={i}
              className="petal absolute top-0 block"
              style={{ left: `${p.l}%`, width: p.s, ["--delay" as string]: p.d, ["--dur" as string]: p.t, ["--sway" as string]: `${p.sw}px`, opacity: 0.85 }}
            >
              <Sprite name={p.sprite} sizes="30px" className="h-auto w-full" />
            </span>
          ))}
        </div>
      </div>

      <div className="relative mx-auto max-w-7xl px-5 py-14 sm:px-8 lg:min-h-[46rem] lg:py-28">
        <div className="max-w-xl">
          <Reveal>
            <p className="text-[0.78rem] font-medium uppercase tracking-[0.24em] text-gold-deep">Wedding World</p>
            <h2 id="wedding-title" className="mt-3 text-[clamp(2.5rem,6.2vw,4.6rem)] font-medium leading-[1.02] text-midnight">
              Your forever deserves its own <em className="italic text-gold-deep">little world.</em>
            </h2>
            <p className="mt-5 text-base text-charcoal/80 sm:text-lg">
              Digital wedding and engagement invitations that carry every detail your guests need, in a space that feels like the day itself.
            </p>
          </Reveal>

          <Reveal delay={120} className="mt-8">
            <div className="relative max-w-md rounded-[1.75rem] border border-gold/70 bg-ivory/95 p-1.5 shadow-object">
              <div className="rounded-[1.4rem] border border-gold/40 px-6 py-6 text-center">
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls="wedding-invite"
                  onClick={() => setOpen((v) => !v)}
                  className="group mx-auto flex w-full flex-col items-center gap-2 rounded-2xl py-1"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-plum text-gold shadow-soft transition-transform duration-500 [transition-timing-function:var(--ease-bounce)] group-hover:scale-110">
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
                      <path d="M12 20.5c-5-3.9-8-6.600-8-10.200A4.300 4.300 0 0 1 8.300 6c1.500 0 2.900.8 3.700 2 .8-1.200 2.200-2 3.700-2A4.300 4.300 0 0 1 20 10.300c0 3.600-3 6.300-8 10.200z" />
                    </svg>
                  </span>
                  <span className="font-heading text-2xl text-plum">
                    {c.extras.partner1} <span className="italic text-gold-deep">&amp;</span> {c.extras.partner2}
                  </span>
                  <span className="text-sm font-medium text-charcoal/70">
                    {open ? "Close the sample invitation" : "Tap to open the sample invitation"}
                  </span>
                </button>

                <div
                  id="wedding-invite"
                  className="grid transition-[grid-template-rows] duration-700 [transition-timing-function:var(--ease-soft)]"
                  style={{ gridTemplateRows: open ? "1fr" : "0fr" }}
                >
                  <div className="overflow-hidden">
                    <div className="space-y-3 pt-5 text-sm" aria-hidden={!open}>
                      <p className="hand text-2xl leading-none text-plum">{c.senderName}</p>
                      <p className="text-charcoal/75">invite you to celebrate their wedding</p>
                      <div className="mx-auto h-px w-16 bg-gold" />
                      <p className="font-heading text-lg text-midnight">
                        {formatWeekday(c.eventDate)}, {formatLongDate(c.eventDate)}
                      </p>
                      <p className="text-charcoal/80">
                        {formatTime(c.eventTime)} · {c.location}
                      </p>
                      <ul className="mx-auto max-w-xs divide-y divide-gold/30 text-left">
                        {schedule.map((s) => (
                          <li key={s.what} className="flex justify-between gap-4 py-1.5">
                            <span className="font-medium text-plum">{s.when}</span>
                            <span className="text-right text-charcoal/80">{s.what}</span>
                          </li>
                        ))}
                      </ul>
                      <p className="pt-1 text-xs text-charcoal/55">Sample details · fictional names and dates</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Reveal>

          <Reveal delay={200}>
            <ul className="mt-6 flex max-w-lg flex-wrap gap-2" aria-label="What a wedding experience can include">
              {POSSIBILITIES.map((p) => (
                <li key={p} className="rounded-full border border-gold-deep/25 bg-ivory/85 px-3 py-1 text-[0.8rem] text-charcoal/80">
                  {p}
                </li>
              ))}
            </ul>
            <div className="mt-8">
              <FilterLink occasion="wedding" className="btn btn-primary">
                Explore Wedding Experiences
              </FilterLink>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
