"use client";

import { useState } from "react";
import { Reveal } from "@/components/ui/Reveal";
import { DiyaLighting } from "@/components/experience/DiyaLighting";
import { RoyalDoors } from "@/components/experience/RoyalDoors";
import { formatLongDate, formatTime, parseSchedule } from "@/lib/format";
import { AddToCalendar, Countdown, PhotoFrame, RsvpForm, x, type TemplateProps } from "./shared";

const Border = () => (
  <div aria-hidden className="mx-auto my-8 flex items-center justify-center gap-3 text-[#e2bc76]">
    <span className="h-px w-16 bg-current" /> <span className="rotate-45 border border-current p-1" /> <span className="h-px w-16 bg-current" />
  </div>
);

export function SacredBeginnings({ content: c }: TemplateProps) {
  const [opened, setOpened] = useState(false);
  const [scroll, setScroll] = useState(false);
  const [run, setRun] = useState(0);
  const p1 = x(c, "partner1", "Bride");
  const p2 = x(c, "partner2", "Groom");
  const tz = x(c, "timezone") || undefined;
  const schedule = parseSchedule(x(c, "schedule"));
  const script = x(c, "scriptTitle");

  return (
    <div className="on-dark min-h-full bg-[#4a1226] text-[#fdf3e3]">
      {/* 1. Royal doors */}
      <section className="relative flex min-h-[100svh] flex-col items-center justify-center overflow-hidden px-6 py-12 text-center" style={{ background: "radial-gradient(70% 55% at 50% 40%, #6a1c37 0%, #4a1226 70%)" }}>
        {script && <p className="telugu text-2xl text-[#e2bc76]">{script}</p>}
        <p className="mt-1 text-xs uppercase tracking-[0.35em] text-[#e2bc76]/80">{c.occasion || "Wedding"} invitation</p>
        <h1 className="mt-4 font-heading text-[clamp(2.6rem,11vw,5.5rem)] font-light leading-[0.95]">
          {p1}
          <span className="block text-[0.32em] italic text-[#e2bc76]">weds</span>
          {p2}
        </h1>
        <div className="mt-8 w-full"><RoyalDoors key={run} dark onOpen={(o) => setOpened(o)} /></div>
        {!opened && <button type="button" onClick={() => setOpened(true)} className="mt-4 text-xs text-[#fdf3e3]/70 underline underline-offset-4">Skip the doors</button>}
      </section>

      {opened && (
        <>
          {/* 2. Diya lighting */}
          <section className="overflow-hidden px-6 py-20 text-center" style={{ background: "radial-gradient(60% 60% at 50% 40%, #5a1630, #4a1226)" }}>
            <h2 className="font-heading text-3xl">Light the <em className="italic text-[#e2bc76]">diya</em></h2>
            <div className="mt-8"><DiyaLighting dark message={x(c, "diyaMessage", "With this light, we begin.")} hint="Tap the diya to light it" /></div>
          </section>

          {/* 3. Couple and family */}
          <Reveal as="section" className="px-6 py-16 text-center">
            <p className="mx-auto max-w-lg font-heading text-xl italic leading-relaxed">{c.message}</p>
            <Border />
            <div className="mx-auto grid max-w-2xl gap-8 sm:grid-cols-2">
              <div><p className="text-xs uppercase tracking-[0.25em] text-[#e2bc76]">The bride</p><p className="mt-2 font-heading text-2xl">{p1}</p><p className="mt-1 text-sm text-[#fdf3e3]/75">{x(c, "family1")}</p></div>
              <div><p className="text-xs uppercase tracking-[0.25em] text-[#e2bc76]">The groom</p><p className="mt-2 font-heading text-2xl">{p2}</p><p className="mt-1 text-sm text-[#fdf3e3]/75">{x(c, "family2")}</p></div>
            </div>
          </Reveal>

          {/* 4. Invitation scroll */}
          <section className="px-6 py-10">
            <div className="mx-auto max-w-md">
              <div aria-hidden className="mx-auto h-3 rounded-full bg-gradient-to-b from-[#f3dc9f] to-[#b98f3e] shadow-object" />
              <div className="grid transition-[grid-template-rows] duration-[1100ms] [transition-timing-function:cubic-bezier(.45,.05,.2,1)]" style={{ gridTemplateRows: scroll ? "1fr" : "0fr" }}>
                <div className="overflow-hidden">
                  <div className="bg-[#fff6e8] px-6 py-10 text-center text-midnight" style={{ backgroundImage: "url(/assets/paper-texture-640.webp)", backgroundSize: "cover" }} aria-hidden={!scroll}>
                    <p className="text-xs uppercase tracking-[0.3em] text-[#8a6a1e]">Muhurtham</p>
                    <p className="mt-3 font-heading text-3xl">{formatLongDate(c.eventDate)}</p>
                    {c.eventTime && <p className="mt-1 text-lg">{formatTime(c.eventTime)}</p>}
                    <div className="mt-6 text-plum"><Countdown date={c.eventDate} time={c.eventTime} tz={tz} /></div>
                    <AddToCalendar className="btn btn-ghost mt-6 !min-h-11 !px-5 !py-2 text-sm" title={`${p1} & ${p2}`} date={c.eventDate} time={c.eventTime} tz={tz} location={[c.location, x(c, "venueAddress")].filter(Boolean).join(", ")} description={c.message} />
                  </div>
                </div>
              </div>
              <div aria-hidden className="mx-auto h-3 rounded-full bg-gradient-to-b from-[#f3dc9f] to-[#b98f3e] shadow-object" />
              <div className="mt-5 text-center">
                <button type="button" onClick={() => setScroll((v) => !v)} aria-expanded={scroll} className="btn btn-gold !min-h-11 !px-6 !py-2 text-sm">{scroll ? "Roll up the invitation" : "Unroll the invitation"}</button>
              </div>
            </div>
          </section>

          {/* 5. Ceremonies */}
          {schedule.length > 0 && (
            <section className="px-6 py-20">
              <h2 className="text-center font-heading text-4xl">Ceremonies</h2>
              <ul className="mx-auto mt-10 max-w-md divide-y divide-[#e2bc76]/30">
                {schedule.map((s) => (
                  <li key={s.what} className="flex items-baseline justify-between gap-4 py-4">
                    <span className="font-heading text-xl">{s.what}</span>
                    <span className="text-right text-sm text-[#e2bc76]">{s.when}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* 6. Venue + photos */}
          <section className="px-6 pb-12 text-center">
            <Border />
            <h2 className="font-heading text-3xl">Venue</h2>
            <p className="mt-3 font-heading text-2xl text-[#e2bc76]">{c.location}</p>
            <p className="mt-1 text-[#fdf3e3]/75">{x(c, "venueAddress")}</p>
          </section>
          {c.photos.length > 0 && (
            <section className="px-4 py-12">
              <h2 className="text-center font-heading text-3xl">Moments <em className="italic text-[#e2bc76]">before the day</em></h2>
              <div className="mx-auto mt-8 grid max-w-3xl grid-cols-3 gap-3">
                {c.photos.map((ph) => (
                  <figure key={ph.id}>
                    <div className="relative aspect-[3/4] overflow-hidden border-2 border-[#e2bc76]/70"><PhotoFrame slot={ph} sprite="el-star-gold" />{ph.sampleSrc && ph.src === ph.sampleSrc && <span className="absolute right-1 top-1 rounded bg-midnight/65 px-1 py-0.5 text-[0.5rem] uppercase text-ivory">Sample art</span>}</div>
                    <figcaption className="mt-2 text-center text-xs text-[#fdf3e3]/75">{ph.caption}</figcaption>
                  </figure>
                ))}
              </div>
            </section>
          )}

          {/* 7. RSVP + blessings */}
          <section className="px-6 py-16 text-center">
            <h2 className="font-heading text-3xl">Will you join us?</h2>
            <p className="mt-2 text-xs text-[#fdf3e3]/60">Sample RSVP: nothing is sent or saved.</p>
            <div className="mt-6"><RsvpForm tone="dark" accent="#b98f3e" /></div>
          </section>
          <section className="px-6 pb-24 text-center">
            <Border />
            <p className="font-heading text-2xl italic">{x(c, "blessing", "Your presence and blessings are our greatest gift.")}</p>
            <button type="button" onClick={() => { setOpened(false); setScroll(false); setRun((r) => r + 1); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="btn btn-light mt-8 !min-h-11 !px-5 !py-2 text-sm">Replay the opening</button>
          </section>
        </>
      )}
    </div>
  );
}
