"use client";

import Image from "next/image";
import { useState } from "react";
import { Reveal } from "@/components/ui/Reveal";
import { DiyaLighting } from "@/components/experience/DiyaLighting";
import { WeddingEntrance } from "@/components/experience/WeddingEntrance";
import { useScene } from "@/components/experience/useScene";
import { usePrefersReducedMotion } from "@/components/ui/hooks";
import { Env } from "@/components/scene/Env";
import { envSrc, v5 } from "@/lib/v5";
import { ceremonyKind, formatLongDate, formatTime, parseCeremonies, type CeremonyKind } from "@/lib/format";
import { AddToCalendar, Countdown, RsvpForm, x, type TemplateProps } from "./shared";
import { Depth, MaskReveal, ScrollScene, Unveil } from "@/components/scroll";
import { Lightbox, SampleTag, SmartImg, isSample, photoById, useLightbox, usePhotos } from "./media";

const ART: Record<CeremonyKind, { src: string; alt: string }> = {
  haldi: { src: "/assets/v25/ceremony-haldi.webp", alt: "Illustrative haldi ceremony setting with golden drapes and brass bowls" },
  mehendi: { src: "/assets/v25/ceremony-mehendi.webp", alt: "Illustrative mehendi setting with sage drapes and flowers" },
  sangeet: { src: "/assets/v25/ceremony-sangeet.webp", alt: "Illustrative sangeet evening in a lantern-lit courtyard" },
  muhurtham: { src: "/assets/v25/ceremony-muhurtham.webp", alt: "Illustrative sacred mandap decorated with flowers" },
  feast: { src: "/assets/v25/ceremony-feast.webp", alt: "Illustrative wedding feast tables under chandeliers" },
};
// Each ceremony colours the scene it appears in; unknown ceremonies keep the maroon house style.
const ATMOS: Record<CeremonyKind | "neutral", { glow: string; edge: string }> = {
  haldi: { glow: "rgba(236,170,40,0.55)", edge: "#8a5a00" },
  mehendi: { glow: "rgba(130,160,110,0.5)", edge: "#2f4a2c" },
  sangeet: { glow: "rgba(150,90,170,0.55)", edge: "#3a1840" },
  muhurtham: { glow: "rgba(246,226,170,0.45)", edge: "#7a5a22" },
  feast: { glow: "rgba(230,130,70,0.5)", edge: "#6a2a12" },
  neutral: { glow: "rgba(226,188,118,0.3)", edge: "#4a1226" },
};
const MAROON = { background: "linear-gradient(180deg, rgba(59,15,32,.35), rgba(37,7,15,.55))" } as const;
const Floral = ({ className = "", flat = false }: { className?: string; flat?: boolean }) => (
  <Image src="/assets/v25/floral-corner.webp" alt="" width={1254} height={1254} sizes="(min-width:1024px) 320px, 180px" aria-hidden className={`pointer-events-none select-none ${flat ? "" : "absolute"} ${className}`} />
);
const Kicker = ({ children }: { children: React.ReactNode }) => <p className="text-xs uppercase tracking-[0.3em] text-[#e2bc76]">{children}</p>;
const Border = () => (
  <div aria-hidden className="mx-auto my-8 flex items-center justify-center gap-3 text-[#e2bc76]">
    <span className="h-px w-16 bg-current" /> <span className="rotate-45 border border-current p-1" /> <span className="h-px w-16 bg-current" />
  </div>
);

export function SacredBeginnings({ content: c }: TemplateProps) {
  const [openCer, setOpenCer] = useState<number | null>(null);
  const lb = useLightbox();
  const reduced = usePrefersReducedMotion();
  const scene = useScene({ reduced });
  const opened = scene.phase === "opening" || scene.phase === "revealed";
  const p1 = x(c, "partner1", "Bride");
  const p2 = x(c, "partner2", "Groom");
  const tz = x(c, "timezone") || undefined;
  const ceremonies = parseCeremonies(x(c, "schedule"));
  const photos = usePhotos(c).filter((p) => p.id !== "venue");
  const venuePhoto = photoById(c, "venue");
  const mapsUrl = /^https?:\/\//.test(x(c, "mapsUrl")) ? x(c, "mapsUrl") : "";
  const script = x(c, "scriptTitle");

  return (
    <div className="on-dark relative isolate min-h-[100dvh] bg-[#3b0f20] text-[#fdf3e3]">
      {opened && (
        <div aria-hidden className="pointer-events-none fixed inset-0 -z-10">
          <Env name="sacred" className="!-z-0" position="50% 40%" />
          <div className="absolute inset-0 bg-[#2a0b17]/80" />
        </div>
      )}
      {/* 1. Cinematic entrance: doors open into the venue, then the invitation rises in */}
      <WeddingEntrance
        scene={scene}
        names={[p1, p2]}
        kicker={`${c.occasion || "Wedding"} invitation`}
        script={script}
        message={c.message}
        dateText={c.eventDate ? formatLongDate(c.eventDate) : ""}
        timeText={c.eventTime ? formatTime(c.eventTime) : ""}
        backdrop={envSrc("sacred", 1448)}
        zoom={1.32}
        family={(x(c, "family1") || x(c, "family2")) ? <>{x(c, "family1") && <p>{x(c, "family1")}</p>}{x(c, "family2") && <p className="mt-1">{x(c, "family2")}</p>}</> : undefined}
      />

      {opened && (
        <>
          {/* 2. Couple introduction: editorial portrait + wide cinematic photograph */}
          <ScrollScene as="section" className="relative overflow-hidden px-5 py-14 sm:px-8 lg:py-24" style={MAROON}>
            {/* the royal entrance melts into the maroon hall */}
            <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#c98d78]/35 to-transparent" />
            <Depth depth={-70} className="pointer-events-none absolute -left-10 -top-10 w-44 opacity-90 lg:-left-6 lg:-top-6 lg:w-72"><Floral flat className="w-full" /></Depth>
            <div className={`relative mx-auto grid max-w-[1280px] items-center gap-10 lg:gap-16 ${photos[0] ? "lg:grid-cols-[5fr_6fr]" : ""}`}>
              {photos[0] && (
                <ScrollScene className="relative mx-auto w-full max-w-md lg:max-w-none">
                  <div className="mask-up relative aspect-[4/5] overflow-hidden rounded-t-[50%] rounded-b-2xl border border-[#e2bc76]/60 shadow-object">
                    <div className="parallax-y absolute -inset-[6%] [--px:14px]"><SmartImg src={photos[0].src!} alt={photos[0].caption || "The couple"} slot={photos[0]} sizes="(min-width:1024px) 40vw, 90vw" /></div>
                    {isSample(photos[0]) && <SampleTag className="bottom-3 left-3" />}
                  </div>
                </ScrollScene>
              )}
              <Reveal delay={120} className="text-center lg:text-left">
                <Kicker>Together with their families</Kicker>
                <h2 className="mt-4 font-heading text-[clamp(2.6rem,6vw,5rem)] font-light leading-[0.98]"><Unveil text={p1} /> <span className="text-[0.5em] italic text-[#e2bc76]">and</span> <Unveil text={p2} /></h2>
                {c.message && <p className="mx-auto mt-6 max-w-xl font-heading text-xl italic leading-relaxed text-[#fdf3e3]/90 lg:mx-0">{c.message}</p>}
                <div className="mt-8 grid gap-6 sm:grid-cols-2">
                  {[[x(c, "family1"), "The bride", p1], [x(c, "family2"), "The groom", p2]].filter(([f]) => f).map(([f, role, nm]) => (
                    <div key={role} className="border-t border-[#e2bc76]/50 pt-4"><Kicker>{role}</Kicker><p className="mt-1 font-heading text-xl">{nm}</p><p className="mt-1 text-sm text-[#fdf3e3]/75">{f}</p></div>
                  ))}
                </div>
                {c.eventDate && <p className="mt-8 inline-block rounded-full border border-[#e2bc76]/60 px-5 py-2 text-sm uppercase tracking-[0.2em] text-[#e2bc76]">{formatLongDate(c.eventDate)}</p>}
              </Reveal>
            </div>
            {photos[1] && (
              <ScrollScene className="relative mx-auto mt-12 max-w-[1280px] lg:mt-20">
                <div className="mask-wipe relative aspect-[16/10] overflow-hidden rounded-2xl border border-[#e2bc76]/40 sm:aspect-[21/9]">
                  <div className="parallax-y absolute -inset-y-[8%] inset-x-0 [--px:20px]"><SmartImg src={photos[1].src!} alt={photos[1].caption || "Pre-wedding portrait"} slot={photos[1]} sizes="(min-width:1280px) 1280px, 100vw" /></div>
                  <div aria-hidden className="absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-[#25070f]/85 to-transparent" />
                  <p className="absolute bottom-3 left-4 font-heading text-lg italic sm:text-xl">{photos[1].caption}</p>
                  {isSample(photos[1]) && <SampleTag className="right-3 top-3" />}
                </div>
              </ScrollScene>
            )}
          </ScrollScene>

          {/* 3. Diya + the invitation details and countdown */}
          <section className="relative overflow-hidden px-5 py-14 sm:px-8 lg:py-20" style={{ background: "radial-gradient(70% 80% at 30% 40%, rgba(106,28,55,.7) 0%, rgba(59,15,32,.4) 75%)" }}>
            {/* jasmine garlands (Asset 90), purely decorative */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img aria-hidden src={v5("garlands")} alt="" width={900} height={1082} draggable={false} loading="lazy" className="pointer-events-none absolute -top-4 -left-10 hidden h-[56%] w-auto select-none opacity-90 lg:block" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img aria-hidden src={v5("garlands")} alt="" width={900} height={1082} draggable={false} loading="lazy" className="pointer-events-none absolute -top-4 -right-10 hidden h-[56%] w-auto -scale-x-100 select-none opacity-90 lg:block" />
            <div className="relative mx-auto grid max-w-[1100px] items-center gap-10 lg:grid-cols-2">
              <div className="text-center">
                <h2 className="font-heading text-3xl">Light the <em className="italic text-[#e2bc76]">diya</em></h2>
                <div className="mt-6"><DiyaLighting dark message={x(c, "diyaMessage", "With this light, we begin.")} hint="Tap the diya to light it" /></div>
              </div>
              <Reveal className="rounded-2xl border border-[#e2bc76]/40 bg-[#25070f]/55 px-6 py-10 text-center">
                <Kicker>Muhurtham</Kicker>
                <p className="mt-3 font-heading text-3xl sm:text-4xl">{formatLongDate(c.eventDate)}</p>
                {c.eventTime && <p className="mt-1 text-lg text-[#e2bc76]">{formatTime(c.eventTime)}</p>}
                <div className="mt-6"><Countdown date={c.eventDate} time={c.eventTime} tz={tz} /></div>
                <AddToCalendar className="btn btn-gold mt-7 !min-h-11 !px-6 !py-2 text-sm" title={`${p1} & ${p2}`} date={c.eventDate} time={c.eventTime} tz={tz} location={[c.location, x(c, "venueAddress")].filter(Boolean).join(", ")} description={c.message} />
              </Reveal>
            </div>
          </section>

          {/* 4. Ceremony collection, generated from the configured schedule */}
          {ceremonies.length > 0 && (
            <section className="relative overflow-hidden px-5 py-14 sm:px-8 lg:py-24" style={MAROON}>
              <div className="mx-auto max-w-[1280px]">
                <Reveal className="text-center"><Kicker>The celebrations</Kicker><h2 className="mt-3 font-heading text-[clamp(2rem,4.5vw,3.4rem)]">Join us for every <em className="italic text-[#e2bc76]">moment</em></h2><p className="mt-2 text-xs text-[#fdf3e3]/60">Scenery shown is illustrative and is not the actual venue.</p></Reveal>
                <ol className="mt-10 space-y-6 lg:space-y-10">
                  {ceremonies.map((cer, i) => {
                    const kind = ceremonyKind(cer.what);
                    const art = kind ? ART[kind] : undefined;
                    const open = openCer === i;
                    const hasMore = !!(cer.detail || c.location);
                    const atm = ATMOS[kind ?? "neutral"];
                    return (
                      <ScrollScene as="li" key={`${cer.what}-${i}`} className="relative">
                        {/* the room takes on this ceremony's colour as it arrives */}
                        <div aria-hidden className="pointer-events-none absolute -inset-x-5 -inset-y-6 -z-0 rounded-[2rem] sm:-inset-x-8" style={{ background: `radial-gradient(70% 90% at ${i % 2 ? "70%" : "30%"} 50%, ${atm.glow}, transparent 75%)`, opacity: "calc(var(--r, 1))" }} />
                        <div className={`relative grid overflow-hidden rounded-2xl border border-[#e2bc76]/40 lg:grid-cols-2 ${i % 2 ? "lg:[&>*:first-child]:order-2" : ""}`} style={{ background: `linear-gradient(135deg, ${atm.edge}f2, #25070ff2)` }}>
                          <div className="relative aspect-[4/3] overflow-hidden lg:aspect-auto lg:min-h-[320px]">
                            {art ? (
                              <MaskReveal shape={i % 2 ? "up" : "wipe"} className="absolute inset-0">
                                <div className="parallax-y absolute -inset-[6%] [--px:12px]"><SmartImg src={art.src} alt={art.alt} sizes="(min-width:1024px) 640px, 100vw" /></div>
                                <SampleTag className="left-3 top-3" />
                              </MaskReveal>
                            ) : (
                              <div className="absolute inset-0 overflow-hidden" style={{ background: "radial-gradient(80% 80% at 50% 40%, #7a2542, #3b0f20)" }}>
                                <Floral className="-bottom-12 -right-12 w-56 opacity-80" />
                                <span aria-hidden className="absolute inset-0 flex items-center justify-center font-heading text-8xl italic text-[#e2bc76]/70">{cer.what.charAt(0)}</span>
                              </div>
                            )}
                          </div>
                          <div className="flex flex-col justify-center p-6 sm:p-10">
                            <p className="font-heading text-2xl text-[#e2bc76] sm:text-3xl">{cer.when || String(i + 1).padStart(2, "0")}</p>
                            <h3 className="mt-2 font-heading text-3xl sm:text-4xl"><Unveil text={cer.what} /></h3>
                            {hasMore && (
                              <>
                                <button type="button" onClick={() => setOpenCer(open ? null : i)} aria-expanded={open} aria-controls={`cer-${i}`} className="mt-5 min-h-11 self-start rounded-full border border-[#e2bc76]/60 px-5 text-sm text-[#e2bc76] hover:bg-[#e2bc76]/10">{open ? "Hide details" : "Details"}</button>
                                <div id={`cer-${i}`} className="grid transition-[grid-template-rows] duration-500 [transition-timing-function:cubic-bezier(.22,.8,.28,1)]" style={{ gridTemplateRows: open ? "1fr" : "0fr" }}>
                                  <div className="overflow-hidden" aria-hidden={!open}>
                                    <div className="space-y-2 pt-5 text-[#fdf3e3]/85">
                                      {cer.detail && <p>{cer.detail}</p>}
                                      {c.location && <p className="text-[#e2bc76]">{c.location}{x(c, "venueAddress") ? `, ${x(c, "venueAddress")}` : ""}</p>}
                                    </div>
                                  </div>
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      </ScrollScene>
                    );
                  })}
                </ol>
              </div>
            </section>
          )}

          {/* 5. Venue */}
          <section className="overflow-hidden px-5 py-14 sm:px-8 lg:py-24" style={{ background: "linear-gradient(180deg, rgba(59,15,32,.4), rgba(37,7,15,.7))" }}>
            <div className="mx-auto grid max-w-[1280px] items-stretch gap-8 lg:grid-cols-[1.15fr_1fr]">
              <Reveal className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-[#e2bc76]/40 lg:aspect-auto lg:min-h-[420px]">
                {venuePhoto ? (
                  <SmartImg src={venuePhoto.src!} alt={venuePhoto.caption || "The venue"} slot={venuePhoto} sizes="(min-width:1024px) 700px, 100vw" />
                ) : (
                  <>
                    <div className="parallax-y absolute -inset-[6%] [--px:14px]"><SmartImg src={envSrc("sacred", 1080)} alt="" sizes="(min-width:1024px) 700px, 100vw" /></div>
                  </>
                )}
              </Reveal>
              <Reveal delay={100} className="flex flex-col justify-center rounded-2xl border border-[#e2bc76]/40 bg-[#25070f]/60 p-7 sm:p-10">
                <Kicker>The venue</Kicker>
                <h2 className="mt-3 font-heading text-[clamp(2rem,4vw,3rem)] leading-tight">{c.location}</h2>
                {x(c, "venueAddress") && <p className="mt-2 text-[#fdf3e3]/80">{x(c, "venueAddress")}</p>}
                <dl className="mt-6 space-y-3 border-t border-[#e2bc76]/30 pt-5 text-sm">
                  <div className="flex justify-between gap-4"><dt className="text-[#e2bc76]">Date</dt><dd>{formatLongDate(c.eventDate)}</dd></div>
                  {c.eventTime && <div className="flex justify-between gap-4"><dt className="text-[#e2bc76]">Muhurtham</dt><dd>{formatTime(c.eventTime)}</dd></div>}
                  {ceremonies.slice(0, 3).map((cer) => <div key={cer.what} className="flex justify-between gap-4"><dt className="text-[#e2bc76]">{cer.what}</dt><dd className="text-right">{cer.when}</dd></div>)}
                </dl>
                <div className="mt-7 flex flex-wrap gap-3">
                  {mapsUrl && <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="btn btn-gold !min-h-11 !px-6 !py-2 text-sm">View directions</a>}
                  <AddToCalendar className="btn btn-light !min-h-11 !px-6 !py-2 text-sm" title={`${p1} & ${p2}`} date={c.eventDate} time={c.eventTime} tz={tz} location={[c.location, x(c, "venueAddress")].filter(Boolean).join(", ")} description={c.message} />
                </div>
              </Reveal>
            </div>
          </section>

          {/* 6. Photo memories: featured + supporting, with a full-screen viewer */}
          {photos.length > 0 && (() => {
            const featuredIdx = photos.length > 2 ? 2 : 0;
            const featured = photos[featuredIdx]!;
            const rest = photos.map((p, i) => ({ p, i })).filter(({ i }) => i !== featuredIdx);
            return (
              <section className="px-5 py-14 sm:px-8 lg:py-24" style={MAROON}>
                <div className="mx-auto max-w-[1280px]">
                  <Reveal className="text-center"><Kicker>Moments</Kicker><h2 className="mt-3 font-heading text-[clamp(2rem,4.5vw,3.4rem)]">Moments <em className="italic text-[#e2bc76]">before the day</em></h2></Reveal>
                  <div className="mt-10 grid gap-4 lg:grid-cols-[7fr_5fr] lg:gap-6">
                    <Reveal>
                      <button type="button" onClick={() => lb.open(featuredIdx)} className="group relative block aspect-[4/5] w-full overflow-hidden rounded-2xl border border-[#e2bc76]/40 sm:aspect-[4/3] lg:aspect-auto lg:h-full lg:min-h-[520px]"><span className="sr-only">Open photo: </span>
                        <SmartImg src={featured.src!} alt="" slot={featured} sizes="(min-width:1024px) 700px, 100vw" className="transition-transform duration-700 group-hover:scale-[1.03]" />
                        <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-[#25070f]/85 to-transparent" />
                        <span className="absolute bottom-3 left-4 text-left font-heading text-xl italic">{featured.caption}</span>
                        {isSample(featured) && <SampleTag className="right-3 top-3" />}
                      </button>
                    </Reveal>
                    <div className="grid grid-cols-2 gap-4 lg:grid-cols-1 lg:grid-rows-2 lg:gap-6">
                      {rest.map(({ p, i }, k) => (
                        <Reveal key={p.id} delay={k * 100}>
                          <button type="button" onClick={() => lb.open(i)} className="group relative block aspect-[4/5] w-full overflow-hidden rounded-2xl border border-[#e2bc76]/40 lg:aspect-auto lg:h-full lg:min-h-[250px]"><span className="sr-only">Open photo: </span>
                            <SmartImg src={p.src!} alt="" slot={p} sizes="(min-width:1024px) 480px, 50vw" className="transition-transform duration-700 group-hover:scale-[1.04]" />
                            <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#25070f]/85 to-transparent" />
                            <span className="absolute bottom-2 left-3 right-3 text-left font-heading text-base italic">{p.caption}</span>
                            {isSample(p) && <SampleTag className="right-2 top-2" />}
                          </button>
                        </Reveal>
                      ))}
                    </div>
                  </div>
                </div>
                <Lightbox photos={photos} index={lb.index} onClose={lb.close} onIndex={lb.set} />
              </section>
            );
          })()}

          {/* 7. RSVP + closing blessing */}
          <section className="relative overflow-hidden px-5 py-14 text-center sm:px-8 lg:py-24" style={{ background: "radial-gradient(70% 70% at 50% 30%, rgba(90,22,48,.7), rgba(37,7,15,.85))" }}>
            <Floral className="-bottom-14 -right-14 w-48 -scale-x-100 opacity-80 lg:w-72" />
            <div className="relative mx-auto max-w-xl">
              <h2 className="font-heading text-3xl sm:text-4xl">Will you join us?</h2>
              <p className="mt-2 text-xs text-[#fdf3e3]/60">Sample RSVP: nothing is sent or saved.</p>
              <div className="mt-6"><RsvpForm tone="dark" accent="#b98f3e" /></div>
              <Border />
              <p className="font-heading text-2xl italic">{x(c, "blessing", "Your presence and blessings are our greatest gift.")}</p>
              <button type="button" onClick={() => { scene.replay(); setOpenCer(null); window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" }); }} className="btn btn-light mt-8 !min-h-11 !px-5 !py-2 text-sm">Replay the entrance</button>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
