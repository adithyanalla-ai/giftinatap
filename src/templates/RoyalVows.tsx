"use client";

import { useState } from "react";
import { Reveal } from "@/components/ui/Reveal";
import { EnvelopeReveal } from "@/components/experience/EnvelopeReveal";
import Image from "next/image";
import { Env } from "@/components/scene/Env";
import { Depth, MaskReveal, ScrollScene, Unveil } from "@/components/scroll";
import { formatLongDate, formatTime, formatWeekday, parseCeremonies } from "@/lib/format";
import { AddToCalendar, Countdown, RsvpForm, RsvpSampleNote, accentVars, x, type TemplateProps } from "./shared";
import { Lightbox, SampleTag, SmartImg, isSample, useLightbox, usePhotos } from "./media";

const IVORY = { backgroundColor: "#fbf6ec", backgroundImage: "url(/assets/v25/bg-ivory.webp)", backgroundSize: "cover", backgroundPosition: "center" } as const;

const GOLD = "text-[#8a6a1e]";

export function RoyalVows({ content: c }: TemplateProps) {
  const [opened, setOpened] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  const [run, setRun] = useState(0);
  const p1 = x(c, "partner1", "Partner one");
  const p2 = x(c, "partner2", "Partner two");
  const tz = x(c, "timezone") || undefined;
  const schedule = parseCeremonies(x(c, "schedule"));
  const photos = usePhotos(c);
  const lb = useLightbox();

  return (
    <div className="min-h-[100dvh] font-body text-charcoal" style={{ ...accentVars(c.accent), ...IVORY }}>
      {/* 1. Premium invitation cover + wax-seal envelope */}
      <section className="relative isolate flex min-h-[100svh] flex-col items-center justify-center overflow-hidden px-6 pt-12 bar-safe text-center">
        <Env name="royal-vows" priority position="50% 45%" />
        <div aria-hidden className="absolute inset-0 -z-[5] bg-gradient-to-b from-[#fbf6ec]/70 via-[#fbf6ec]/35 to-[#fbf6ec]/80" />
        <div aria-hidden className="absolute inset-4 border border-[#e2bc76]/70 sm:inset-8" />
        <div aria-hidden className="absolute inset-6 border border-[#e2bc76]/40 sm:inset-10" />
        <p className={`relative z-[1] text-xs uppercase tracking-[0.35em] ${GOLD}`}>{opened ? "Together with their families" : "By hand, with love"}</p>
        {/* Both headings share one grid cell, so opening the envelope never changes the section height or moves the page. */}
        <div className="relative z-[1] mt-3 grid place-items-center sm:mt-4">
          <div aria-hidden={opened} className="col-start-1 row-start-1 flex items-center justify-center" style={{ opacity: opened ? 0 : 1, transition: "opacity 500ms ease", pointerEvents: "none" }}>
            <p className="whitespace-nowrap font-heading text-[clamp(1.9rem,min(8vw,6.4svh),3.4rem)] font-light italic leading-tight text-[var(--accent)]">An invitation<br />awaits you</p>
          </div>
          <div className="col-start-1 row-start-1" style={{ opacity: opened ? 1 : 0, transform: opened ? "none" : "translateY(14px)", transition: "opacity 900ms cubic-bezier(.22,.8,.28,1), transform 900ms cubic-bezier(.22,.8,.28,1)" }} aria-hidden={!opened}>
            <h1 className="font-heading text-[clamp(2rem,min(10vw,7.2svh),4.4rem)] font-light leading-[0.95] text-[var(--accent)] [text-wrap:balance]">
              {p1}
              <span className={`block text-[0.35em] italic ${GOLD}`}>and</span>
              {p2}
            </h1>
            <p className="mt-2 font-heading text-base italic sm:mt-3 sm:text-lg">request the pleasure of your company</p>
          </div>
        </div>
        {/* Envelope width is limited by the height left after the text, the skip link and the docked bar, so the whole intro fits one viewport. */}
        <div className="relative z-[1] mt-1 w-full" style={{ maxWidth: "clamp(11rem, min(30rem, calc((90svh - 21rem) / 1.12)), 92vw)" }} key={run}>
          <EnvelopeReveal priority onOpened={() => setOpened(true)} onReset={() => setOpened(false)} hint="Tap the wax seal" ariaLabel="Tap the wax seal to open the invitation">
            <p className="hand text-[5.4cqw] leading-none text-plum">{p1} &amp; {p2}</p>
            <p className="mt-[2.4cqw] font-heading text-[4.6cqw] italic leading-[1.25] text-midnight">invite you to celebrate their wedding</p>
            <p className="mt-[2.6cqw] font-heading text-[4.4cqw] text-plum">{formatLongDate(c.eventDate)}</p>
          </EnvelopeReveal>
        </div>
        <button type="button" data-intro-gate disabled={opened} tabIndex={opened ? -1 : 0} aria-hidden={opened} onClick={() => setOpened(true)} className={`relative z-10 mt-5 min-h-11 px-3 text-xs text-charcoal/75 underline underline-offset-4 ${opened ? "invisible" : ""}`}>Skip the envelope</button>
      </section>

      {opened && (
        <>
          {/* 1b. Panoramic couple photograph: opens like a folded sheet as you scroll, and the picture settles in */}
          {photos[2] ? (
            <ScrollScene as="section" className="relative px-0 pb-4 pt-2 sm:px-8">
              <div className="mx-auto max-w-[1400px]">
                <MaskReveal shape="up" className="relative aspect-[4/5] w-full overflow-hidden sm:aspect-[21/9]">
                  <Depth depth={50} className="absolute -inset-y-[10%] inset-x-0"><SmartImg src={photos[2].src!} alt={photos[2].caption || "The couple"} slot={photos[2]} sizes="(min-width:1400px) 1400px, 100vw" /></Depth>
                  <div aria-hidden className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#fbf6ec]/90 to-transparent" />
                  {isSample(photos[2]) && <SampleTag className="right-3 top-3" />}
                </MaskReveal>
                <p className="mt-3 text-center font-heading text-lg italic"><Unveil text={`${formatLongDate(c.eventDate)}`} /></p>
              </div>
            </ScrollScene>
          ) : null}

          {/* 2. The invitation: portrait beside the words */}
          <section className="px-5 py-14 sm:px-8 lg:py-24">
            <div className={`mx-auto grid max-w-[1200px] items-center gap-10 lg:gap-16 ${photos[0] ? "lg:grid-cols-[5fr_6fr]" : ""}`}>
              {photos[0] && (
                <ScrollScene className="mx-auto w-full max-w-md">
                  <button type="button" onClick={() => lb.open(0)} className="mask-up group relative block aspect-[4/5] w-full border border-[#e2bc76] bg-white p-3 shadow-soft" style={{ transform: "rotate(calc((1 - var(--r, 1)) * -3deg))" }}><span className="sr-only">Open photo: </span>
                    <span className="relative block h-full w-full overflow-hidden">
                      <SmartImg src={photos[0].src!} alt="" slot={photos[0]} sizes="(min-width:1024px) 440px, 90vw" className="transition-transform duration-700 group-hover:scale-[1.03]" />
                      {isSample(photos[0]) && <SampleTag className="left-2 top-2" />}
                    </span>
                  </button>
                </ScrollScene>
              )}
              <ScrollScene className="text-center">
                <p className={`text-xs uppercase tracking-[0.35em] ${GOLD}`}>The invitation</p>
                <p className="mx-auto mt-5 max-w-lg font-heading text-2xl italic leading-relaxed sm:text-3xl"><Unveil text={c.message} /></p>
                <div className="mx-auto my-8 h-px w-20 bg-[#e2bc76]" />
                <p className="font-heading text-3xl">{formatWeekday(c.eventDate)}</p>
                <p className="font-heading text-xl text-[var(--accent)]">{formatLongDate(c.eventDate)}</p>
                {c.eventTime && <p className="mt-1 text-sm uppercase tracking-[0.2em]">{formatTime(c.eventTime)}</p>}
                <AddToCalendar className="btn btn-ghost mt-6 !min-h-11 !px-5 !py-2 text-sm" title={`${p1} & ${p2} wedding`} date={c.eventDate} time={c.eventTime} tz={tz} location={[c.location, x(c, "venueAddress")].filter(Boolean).join(", ")} description={c.message} />
              </ScrollScene>
            </div>
          </section>

          {/* 3. Live countdown */}
          <section className="bg-[var(--accent)] px-6 py-12 text-center text-ivory lg:py-16">
            <p className="mb-6 text-xs uppercase tracking-[0.3em] text-[#e2bc76]">Counting down</p>
            <Countdown date={c.eventDate} time={c.eventTime} tz={tz} />
          </section>

          {/* 4. Interactive schedule, with the pre-wedding photograph beside it */}
          {schedule.length > 0 && (
            <section className="px-5 py-14 sm:px-8 lg:py-24">
              <div className={`mx-auto grid max-w-[1200px] items-center gap-10 lg:gap-16 ${photos[1] ? "lg:grid-cols-2" : ""}`}>
                <div>
                  <h2 className="text-center font-heading text-4xl lg:text-left">The <em className="italic text-[var(--accent)]">day</em></h2>
                  <ol className="mx-auto mt-10 max-w-md border-l border-[#e2bc76] pl-6 lg:mx-0">
                    {schedule.map((s, i) => (
                      <li key={`${s.what}-${i}`} className="relative pb-6 last:pb-0">
                        <span className={`absolute -left-[1.85rem] top-2 h-3 w-3 rounded-full transition-all ${sel === i ? "scale-150 bg-[var(--accent)]" : "bg-[#e2bc76]"}`} />
                        <button type="button" aria-expanded={sel === i} onClick={() => setSel(sel === i ? null : i)} className="block min-h-11 w-full text-left">
                          <p className={`text-sm font-medium ${GOLD}`}>{s.when}</p>
                          <p className="font-heading text-xl">{s.what}</p>
                        </button>
                        <div className="grid transition-[grid-template-rows] duration-500" style={{ gridTemplateRows: sel === i ? "1fr" : "0fr" }}>
                          <div className="overflow-hidden text-sm text-charcoal/75" aria-hidden={sel !== i}>
                            {s.detail && <p className="pt-1">{s.detail}</p>}
                            <p className="pt-1">{c.location}{x(c, "venueAddress") ? `, ${x(c, "venueAddress")}` : ""}</p>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                  <p className="mt-6 text-center text-xs text-charcoal/75 lg:text-left">Tap an event for its details</p>
                </div>
                {photos[1] && (
                  <Reveal>
                    <button type="button" onClick={() => lb.open(1)} className="group relative block aspect-[4/3] w-full overflow-hidden border border-[#e2bc76] bg-white p-3 shadow-soft"><span className="sr-only">Open photo: </span>
                      <span className="relative block h-full w-full overflow-hidden">
                        <SmartImg src={photos[1].src!} alt="" slot={photos[1]} sizes="(min-width:1024px) 560px, 92vw" className="transition-transform duration-700 group-hover:scale-[1.03]" />
                        {isSample(photos[1]) && <SampleTag className="left-2 top-2" />}
                      </span>
                    </button>
                    <p className="mt-2 text-center font-heading text-sm italic">{photos[1].caption}</p>
                  </Reveal>
                )}
              </div>
            </section>
          )}

          {/* 5. Our story: editorial collage (the first two photographs appear above, the rest here) */}
          {photos.length > 3 && (
            <section className="px-5 py-14 sm:px-8 lg:py-24">
              <h2 className="text-center font-heading text-4xl">Our <em className="italic text-[var(--accent)]">story</em></h2>
              <div className="mx-auto mt-10 grid max-w-[1200px] gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {photos.slice(3).map((ph, k) => {
                  const i = k + 3;
                  return (
                    <ScrollScene as="figure" key={ph.id} className={k === 0 ? `sm:col-span-2 ${photos.length === 4 ? "lg:col-span-3" : "lg:col-span-2"}` : k % 2 ? "lg:mt-10" : ""}>
                      <button type="button" onClick={() => lb.open(i)} className={`mask-up group relative block w-full overflow-hidden border-[5px] border-white shadow-soft outline outline-1 outline-[#e2bc76]/60 ${k === 0 ? "aspect-[16/9]" : "aspect-[4/5] sm:aspect-square lg:aspect-[4/5]"}`}><span className="sr-only">Open photo: </span>
                        <SmartImg src={ph.src!} alt="" slot={ph} sizes="(min-width:1024px) 760px, 92vw" className="transition-transform duration-700 group-hover:scale-[1.04]" />
                        {isSample(ph) && <SampleTag className="right-2 top-2" />}
                      </button>
                      <figcaption className="mt-2 text-center font-heading text-sm italic">{ph.caption}</figcaption>
                    </ScrollScene>
                  );
                })}
              </div>
            </section>
          )}

          {/* 6. Venue */}
          <section className="relative overflow-hidden bg-white/70 px-6 py-14 text-center lg:py-20">
            <Image src="/assets/v25/floral-corner.webp" alt="" width={1254} height={1254} sizes="220px" aria-hidden className="pointer-events-none absolute -right-10 -top-10 w-40 -scale-x-100 opacity-60 sm:w-56" />
            <h2 className="relative font-heading text-4xl">Venue</h2>
            <p className="relative mt-4 font-heading text-2xl text-[var(--accent)]">{c.location}</p>
            <p className="relative mt-1 text-charcoal/80">{x(c, "venueAddress")}</p>
          </section>

          {/* 7. RSVP + closing invitation */}
          <section className="px-6 pb-12 pt-20 text-center">
            <h2 className="font-heading text-4xl">Kindly <em className="italic text-[var(--accent)]">reply</em></h2>
            <RsvpSampleNote className="mt-2 text-xs text-charcoal/75" />
            <div className="mt-8"><RsvpForm accent="var(--accent)" /></div>
          </section>
          <section className="px-6 pb-24 text-center">
            <div className="mx-auto my-6 h-px w-20 bg-[#e2bc76]" />
            <p className="font-heading text-2xl italic">We cannot wait to celebrate with you.</p>
            <p className="hand mt-3 text-3xl text-[var(--accent)]">{p1} &amp; {p2}</p>
            <button type="button" onClick={() => { setOpened(false); setRun((r) => r + 1); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="btn btn-ghost mt-8 !min-h-11 !px-5 !py-2 text-sm">Replay the invitation</button>
          </section>
          <Lightbox photos={photos} index={lb.index} onClose={lb.close} onIndex={lb.set} />
        </>
      )}
    </div>
  );
}
