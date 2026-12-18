"use client";

import { useState } from "react";
import { Reveal } from "@/components/ui/Reveal";
import { EnvelopeReveal } from "@/components/experience/EnvelopeReveal";
import { formatLongDate, formatTime, formatWeekday, parseSchedule } from "@/lib/format";
import { AddToCalendar, Countdown, PhotoFrame, RsvpForm, accentVars, x, type TemplateProps } from "./shared";

const GOLD = "text-[#8a6a1e]";

export function RoyalVows({ content: c }: TemplateProps) {
  const [opened, setOpened] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  const [run, setRun] = useState(0);
  const p1 = x(c, "partner1", "Partner one");
  const p2 = x(c, "partner2", "Partner two");
  const tz = x(c, "timezone") || undefined;
  const schedule = parseSchedule(x(c, "schedule"));

  return (
    <div className="min-h-full bg-[#fbf4e8] font-body text-charcoal" style={accentVars(c.accent)}>
      {/* 1. Premium invitation cover + wax-seal envelope */}
      <section className="relative flex min-h-[100svh] flex-col items-center justify-center overflow-hidden px-6 py-10 text-center">
        <div aria-hidden className="absolute inset-4 border border-[#e2bc76]/70 sm:inset-8" />
        <div aria-hidden className="absolute inset-6 border border-[#e2bc76]/40 sm:inset-10" />
        <p className={`text-xs uppercase tracking-[0.35em] ${GOLD}`}>{opened ? "Together with their families" : "By hand, with love"}</p>
        <div className="relative">
        <div aria-hidden={opened} className="absolute inset-0 flex flex-col items-center justify-center" style={{ opacity: opened ? 0 : 1, transition: "opacity 500ms ease", pointerEvents: "none" }}>
          <p className="font-heading text-[clamp(2rem,8vw,3.4rem)] font-light italic leading-tight text-[var(--accent)]">An invitation<span className="block">awaits you</span></p>
        </div>
        <div style={{ opacity: opened ? 1 : 0, transform: opened ? "none" : "translateY(14px)", transition: "opacity 900ms cubic-bezier(.22,.8,.28,1), transform 900ms cubic-bezier(.22,.8,.28,1)" }} aria-hidden={!opened}>
          <h1 className="mt-5 font-heading text-[clamp(2.4rem,10vw,5rem)] font-light leading-[0.95] text-[var(--accent)]">
            {p1}
            <span className={`block text-[0.35em] italic ${GOLD}`}>and</span>
            {p2}
          </h1>
          <p className="mt-3 font-heading text-lg italic">request the pleasure of your company</p>
        </div>
        </div>
        <div className="mt-1 w-full max-w-[min(420px,46svh)]" key={run}>
          <EnvelopeReveal onOpened={() => setOpened(true)} onReset={() => setOpened(false)} hint="Tap the wax seal" ariaLabel="Tap the wax seal to open the invitation">
            <p className="hand text-[5.4cqw] leading-none text-plum">{p1} &amp; {p2}</p>
            <p className="mt-[2.4cqw] font-heading text-[4.6cqw] italic leading-[1.25] text-midnight">invite you to celebrate their wedding</p>
            <p className="mt-[2.6cqw] font-heading text-[4.4cqw] text-plum">{formatLongDate(c.eventDate)}</p>
          </EnvelopeReveal>
        </div>
        {!opened && <button type="button" onClick={() => setOpened(true)} className="mt-6 text-xs text-charcoal/60 underline underline-offset-4">Skip the envelope</button>}
      </section>

      {opened && (
        <>
          {/* 2. The invitation */}
          <Reveal as="section" className="px-6 py-20 text-center">
            <p className="mx-auto max-w-lg font-heading text-2xl italic leading-relaxed">{c.message}</p>
            <div className="mx-auto my-8 h-px w-20 bg-[#e2bc76]" />
            <p className="font-heading text-3xl">{formatWeekday(c.eventDate)}</p>
            <p className="font-heading text-xl text-[var(--accent)]">{formatLongDate(c.eventDate)}</p>
            {c.eventTime && <p className="mt-1 text-sm uppercase tracking-[0.2em]">{formatTime(c.eventTime)}</p>}
            <AddToCalendar className="btn btn-ghost mt-6 !min-h-11 !px-5 !py-2 text-sm" title={`${p1} & ${p2} wedding`} date={c.eventDate} time={c.eventTime} tz={tz} location={[c.location, x(c, "venueAddress")].filter(Boolean).join(", ")} description={c.message} />
          </Reveal>

          {/* 3. Live countdown */}
          <section className="bg-[var(--accent)] px-6 py-16 text-center text-ivory">
            <p className="mb-6 text-xs uppercase tracking-[0.3em] text-[#e2bc76]">Counting down</p>
            <Countdown date={c.eventDate} time={c.eventTime} tz={tz} />
          </section>

          {/* 4. Interactive schedule */}
          {schedule.length > 0 && (
            <section className="px-6 py-20">
              <h2 className="text-center font-heading text-4xl">The <em className="italic text-[var(--accent)]">day</em></h2>
              <ol className="mx-auto mt-10 max-w-md border-l border-[#e2bc76] pl-6">
                {schedule.map((s, i) => (
                  <li key={s.what} className="relative pb-6 last:pb-0">
                    <span className={`absolute -left-[1.85rem] top-2 h-3 w-3 rounded-full transition-all ${sel === i ? "scale-150 bg-[var(--accent)]" : "bg-[#e2bc76]"}`} />
                    <button type="button" aria-expanded={sel === i} onClick={() => setSel(sel === i ? null : i)} className="block w-full text-left">
                      <p className={`text-sm font-medium ${GOLD}`}>{s.when}</p>
                      <p className="font-heading text-xl">{s.what}</p>
                    </button>
                    <div className="grid transition-[grid-template-rows] duration-500" style={{ gridTemplateRows: sel === i ? "1fr" : "0fr" }}>
                      <p className="overflow-hidden text-sm text-charcoal/75"><span className="block pt-1">{c.location}{x(c, "venueAddress") ? `, ${x(c, "venueAddress")}` : ""}</span></p>
                    </div>
                  </li>
                ))}
              </ol>
              <p className="mt-6 text-center text-xs text-charcoal/55">Tap an event for its location</p>
            </section>
          )}

          {/* 5. Couple photographs */}
          {c.photos.length > 0 && (
            <section className="px-4 py-16">
              <h2 className="text-center font-heading text-4xl">Our <em className="italic text-[var(--accent)]">story</em></h2>
              <div className="mx-auto mt-10 grid max-w-3xl grid-cols-2 gap-3">
                {c.photos.map((ph, i) => (
                  <figure key={ph.id} className={i % 3 === 0 ? "col-span-2" : ""}>
                    <div className={`relative overflow-hidden border-[5px] border-white shadow-soft outline outline-1 outline-[#e2bc76]/60 ${i % 3 === 0 ? "aspect-[16/9]" : "aspect-square"}`}>
                      <PhotoFrame slot={ph} sprite="el-star-gold" />
                      {ph.sampleSrc && ph.src === ph.sampleSrc && <span className="absolute right-2 top-2 rounded bg-midnight/65 px-1.5 py-0.5 text-[0.55rem] uppercase tracking-wider text-ivory">Sample art</span>}
                    </div>
                    <figcaption className="mt-2 text-center font-heading text-sm italic">{ph.caption}</figcaption>
                  </figure>
                ))}
              </div>
            </section>
          )}

          {/* 6. Venue */}
          <section className="bg-white/70 px-6 py-20 text-center">
            <h2 className="font-heading text-4xl">Venue</h2>
            <p className="mt-4 font-heading text-2xl text-[var(--accent)]">{c.location}</p>
            <p className="mt-1 text-charcoal/70">{x(c, "venueAddress")}</p>
          </section>

          {/* 7. RSVP + closing invitation */}
          <section className="px-6 pb-12 pt-20 text-center">
            <h2 className="font-heading text-4xl">Kindly <em className="italic text-[var(--accent)]">reply</em></h2>
            <p className="mt-2 text-xs text-charcoal/55">Sample RSVP: nothing is sent or saved.</p>
            <div className="mt-8"><RsvpForm accent="var(--accent)" /></div>
          </section>
          <section className="px-6 pb-24 text-center">
            <div className="mx-auto my-6 h-px w-20 bg-[#e2bc76]" />
            <p className="font-heading text-2xl italic">We cannot wait to celebrate with you.</p>
            <p className="hand mt-3 text-3xl text-[var(--accent)]">{p1} &amp; {p2}</p>
            <button type="button" onClick={() => { setOpened(false); setRun((r) => r + 1); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="btn btn-ghost mt-8 !min-h-11 !px-5 !py-2 text-sm">Replay the invitation</button>
          </section>
        </>
      )}
    </div>
  );
}
