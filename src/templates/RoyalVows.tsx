"use client";

import { useState } from "react";
import { Art } from "@/components/ui/Art";
import { Reveal } from "@/components/ui/Reveal";
import { formatLongDate, formatTime, formatWeekday, parseSchedule } from "@/lib/format";
import { Countdown, PhotoFrame, RsvpForm, accentVars, x, type TemplateProps } from "./shared";

export function RoyalVows({ content: c }: TemplateProps) {
  const [open, setOpen] = useState(false);
  const p1 = x(c, "partner1", "Partner one");
  const p2 = x(c, "partner2", "Partner two");
  const schedule = parseSchedule(x(c, "schedule"));
  const gold = "text-[#8a6a1e]";

  return (
    <div className="min-h-full bg-[#fbf4e8] font-body text-charcoal" style={accentVars(c.accent)}>
      <section className="relative flex min-h-[100svh] flex-col items-center justify-center px-6 text-center">
        <div aria-hidden className="absolute inset-4 border border-[#e2bc76]/70 sm:inset-8" />
        <div aria-hidden className="absolute inset-6 border border-[#e2bc76]/40 sm:inset-10" />
        <p className={`text-xs uppercase tracking-[0.35em] ${gold}`}>{c.senderName || "Together with their families"}</p>
        <h1 className="mt-6 font-heading text-[clamp(3rem,13vw,6.5rem)] font-light leading-[0.95] text-[var(--accent)]">
          {p1}
          <span className={`block text-[0.35em] italic ${gold}`}>and</span>
          {p2}
        </h1>
        <p className="mt-6 font-heading text-lg italic">request the pleasure of your company</p>
        <button type="button" onClick={() => setOpen(true)} disabled={open} className="group relative mt-8 w-[min(78vw,340px)] disabled:cursor-default" aria-label={open ? "Invitation opened" : "Open the invitation"}>
          <Art asset="envelope" alt="" sizes="340px" priority className={`h-auto w-full drop-shadow-[0_22px_20px_rgba(107,54,87,0.22)] transition-all duration-700 ${open ? "scale-90 opacity-40" : "group-hover:-translate-y-1 group-active:scale-95"}`} />
        </button>
        <p className="mt-3 text-sm">{open ? "Scroll to read the invitation" : "Tap the envelope to open"}</p>
      </section>

      {open && (
        <>
          <Reveal as="section" className="px-6 py-20 text-center">
            <p className="mx-auto max-w-lg font-heading text-2xl italic leading-relaxed">{c.message}</p>
            <div className="mx-auto my-8 h-px w-20 bg-[#e2bc76]" />
            <p className="font-heading text-3xl">{formatWeekday(c.eventDate)}</p>
            <p className="font-heading text-xl text-[var(--accent)]">{formatLongDate(c.eventDate)}</p>
            {c.eventTime && <p className="mt-1 text-sm uppercase tracking-[0.2em]">{formatTime(c.eventTime)}</p>}
          </Reveal>

          <section className="bg-[var(--accent)] px-6 py-16 text-center text-ivory">
            <p className="mb-6 text-xs uppercase tracking-[0.3em] text-[#e2bc76]">Counting down</p>
            <Countdown date={c.eventDate} time={c.eventTime} />
          </section>

          {schedule.length > 0 && (
            <section className="px-6 py-20">
              <h2 className="text-center font-heading text-4xl">The <em className="italic text-[var(--accent)]">day</em></h2>
              <ol className="mx-auto mt-10 max-w-md border-l border-[#e2bc76] pl-6">
                {schedule.map((s) => (
                  <li key={s.what} className="relative pb-8 last:pb-0">
                    <span className="absolute -left-[1.85rem] top-1.5 h-3 w-3 rounded-full bg-[#e2bc76]" />
                    <p className={`text-sm font-medium ${gold}`}>{s.when}</p>
                    <p className="font-heading text-xl">{s.what}</p>
                  </li>
                ))}
              </ol>
            </section>
          )}

          <section className="bg-white/70 px-6 py-20 text-center">
            <h2 className="font-heading text-4xl">Venue</h2>
            <p className="mt-4 font-heading text-2xl text-[var(--accent)]">{c.location}</p>
            <p className="mt-1 text-charcoal/70">{x(c, "venueAddress")}</p>
          </section>

          {c.photos.length > 0 && (
            <section className="px-4 py-20">
              <h2 className="text-center font-heading text-4xl">Our <em className="italic text-[var(--accent)]">story</em></h2>
              <div className="mx-auto mt-10 grid max-w-3xl grid-cols-2 gap-3">
                {c.photos.map((ph, i) => (
                  <figure key={ph.id} className={i % 3 === 0 ? "col-span-2" : ""}>
                    <div className={`overflow-hidden border-4 border-white shadow-soft ${i % 3 === 0 ? "aspect-[16/9]" : "aspect-square"}`}><PhotoFrame slot={ph} sprite="el-star-gold" /></div>
                    <figcaption className="mt-2 text-center font-heading text-sm italic">{ph.caption}</figcaption>
                  </figure>
                ))}
              </div>
            </section>
          )}

          <section className="px-6 pb-24 pt-10 text-center">
            <h2 className="font-heading text-4xl">Kindly <em className="italic text-[var(--accent)]">reply</em></h2>
            <div className="mt-8"><RsvpForm accent={`var(--accent)`} /></div>
          </section>
        </>
      )}
    </div>
  );
}
