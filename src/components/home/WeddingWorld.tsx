"use client";

import { Reveal } from "@/components/ui/Reveal";
import { Depth, ScrollScene } from "@/components/scroll";
import { RoyalDoors } from "@/components/experience/RoyalDoors";
import { CurtainReveal } from "@/components/experience/CurtainReveal";
import { FilterLink } from "./FilterLink";
import { getTemplate } from "@/lib/templates/registry";
import { formatLongDate, formatTime, formatWeekday, parseSchedule } from "@/lib/format";

const POSSIBILITIES = ["Couple names", "Event dates", "Venue", "Wedding schedule", "Photographs", "RSVP, when configured", "Personalised messages"];

export function WeddingWorld() {
  const t = getTemplate("royal-vows")!;
  const c = t.sample;
  const schedule = parseSchedule(c.extras.schedule ?? "");

  return (
    <section
      id="wedding"
      aria-labelledby="wedding-title"
      className="relative overflow-hidden"
      style={{ background: "linear-gradient(180deg,#fff8f0,#f7e8d4 50%,#fff8f0)" }}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-[10%] top-[10%] h-[60%] w-[55%] rounded-full opacity-70 blur-3xl" style={{ background: "radial-gradient(closest-side, rgba(226,188,118,0.35), transparent)" }} />
      </div>

      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 py-16 sm:px-8 lg:grid-cols-[1fr_0.8fr] lg:gap-16 lg:py-24">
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
                <div className="flex flex-col items-center gap-2">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-plum text-gold shadow-soft" aria-hidden>
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><path d="M12 20.5c-5-3.9-8-6.600-8-10.200A4.300 4.300 0 0 1 8.300 6c1.500 0 2.900.8 3.700 2 .8-1.200 2.200-2 3.700-2A4.300 4.300 0 0 1 20 10.300c0 3.600-3 6.300-8 10.200z" /></svg>
                  </span>
                  <span className="font-heading text-2xl text-plum">
                    {c.extras.partner1} <span className="italic text-gold-deep">&amp;</span> {c.extras.partner2}
                  </span>
                </div>
                <CurtainReveal className="mt-4" label="Draw the curtains">
                  <div className="space-y-3 px-1 py-3 text-sm">
                    <p className="hand text-2xl leading-none text-plum">{c.senderName}</p>
                    <p className="text-charcoal/75">invite you to celebrate their wedding</p>
                    <div className="mx-auto h-px w-16 bg-gold" />
                    <p className="font-heading text-lg text-midnight">{formatWeekday(c.eventDate)}, {formatLongDate(c.eventDate)}</p>
                    <p className="text-charcoal/80">{formatTime(c.eventTime)} · {c.location}</p>
                    <ul className="mx-auto max-w-xs divide-y divide-gold/30 text-left">
                      {schedule.map((s) => (
                        <li key={s.what} className="flex justify-between gap-4 py-1.5">
                          <span className="font-medium text-plum">{s.when}</span>
                          <span className="text-right text-charcoal/80">{s.what}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="pt-1 text-xs text-charcoal/75">Sample details · fictional names and dates</p>
                  </div>
                </CurtainReveal>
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
        <ScrollScene className="relative pb-6">
          <Depth depth={-34}><RoyalDoors /></Depth>
        </ScrollScene>
      </div>
    </section>
  );
}
