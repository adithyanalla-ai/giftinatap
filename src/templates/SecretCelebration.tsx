"use client";

import { sfx } from "@/lib/sound";
import { useState } from "react";
import { useScene } from "@/components/experience/useScene";
import { usePrefersReducedMotion } from "@/components/ui/hooks";
import { Art, Sprite } from "@/components/ui/Art";
import { Reveal } from "@/components/ui/Reveal";
import { ScratchReveal } from "@/components/experience/ScratchReveal";
import { BALLOON_SPRITES } from "@/lib/assets";
import { formatLongDate, formatTime, formatWeekday } from "@/lib/format";
import { AddToCalendar, Confetti, Countdown, accentVars, x, type TemplateProps } from "./shared";
import { Depth, ScrollScene, Unveil } from "@/components/scroll";
import { Lightbox, SampleTag, SmartImg, isSample, useLightbox, usePhotos } from "./media";

export function SecretCelebration({ content: c }: TemplateProps) {
  const reduced = usePrefersReducedMotion();
  const scene = useScene({ anticipate: 200, opening: 700, reduced });
  const broken = scene.phase === "opening" || scene.phase === "revealed"; // seal broken
  const [revealed, setRevealed] = useState(false); // scratch complete
  const [burst, setBurst] = useState(0);
  const [finale, setFinale] = useState(false);
  const lb = useLightbox();
  const photos = usePhotos(c);
  const surprise = photos.length > 2 ? photos[photos.length - 1] : undefined; // the last photo is the surprise gift
  const crowd = surprise ? photos.slice(0, -1) : photos;
  const tz = x(c, "timezone") || undefined;
  const honoree = x(c, "honoree", "Someone special");
  const reveal = () => { setRevealed(true); setBurst((b) => b + 1); };

  return (
    <div className="on-dark min-h-[100dvh] bg-[#2a2143] text-ivory" style={accentVars(c.accent)}>
      <Confetti burst={burst} />

      {/* 1. Sealed secret invitation */}
      <section className="relative flex min-h-[100svh] flex-col items-center justify-center overflow-hidden px-6 py-12 text-center">
        <div aria-hidden className="absolute inset-0" style={{ background: "radial-gradient(60% 50% at 50% 40%, #4b3a78, #2a2143 70%)" }} />
        <div aria-hidden className="absolute inset-0" style={{ background: "radial-gradient(70% 55% at 50% 45%, #b8527a 0%, #6b3657 55%, #2a2143 100%)", opacity: revealed ? 1 : 0, transition: `opacity ${reduced ? 0 : 1500}ms ease` }} />
        <div aria-hidden className="absolute left-1/2 top-[40%] h-[80vmin] w-[80vmin] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: "radial-gradient(closest-side, rgba(255,210,140,0.55), transparent 70%)", opacity: revealed ? 1 : 0, transition: `opacity ${reduced ? 0 : 1500}ms ease` }} />
        {[0, 1, 2, 3].map((i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={i} src={BALLOON_SPRITES[i]} alt="" aria-hidden className="float absolute w-[12%] max-w-[70px] opacity-40" style={{ left: `${[6, 80, 14, 84][i]}%`, top: `${[12, 18, 70, 64][i]}%`, ["--delay" as string]: `${-i * 1.5}s` }} />
        ))}
        <div className="relative w-full max-w-md">
          <p className="hand text-3xl text-[#ffb8a0]">psst, {c.recipientName || "you"}…</p>
          <h1 className="mt-3 text-[clamp(2.4rem,10vw,4.5rem)] font-medium leading-none">You are invited to a <em className="italic text-[#e2bc76]">secret.</em></h1>

          {!broken ? (
            <button type="button" data-intro-gate onClick={() => { sfx("seal"); scene.start(); }} disabled={scene.phase !== "closed"} className="group mx-auto mt-10 block w-48" aria-label="Tap to break the seal and reveal the secret">
              <Art asset="bunny" alt="" sizes="192px" priority style={{ animation: scene.phase === "anticipating" && !reduced ? "gift-shake 200ms ease-in-out" : undefined }} className="sway h-auto w-full drop-shadow-[0_20px_20px_rgba(0,0,0,0.4)] transition-transform group-active:scale-95" />
              <span className="mt-4 inline-block rounded-full border border-white/30 px-5 py-2 text-sm hint-bob">Tap to break the seal</span>
            </button>
          ) : (
            <div className="note-in mt-8">
              {/* 2. Scratch (or button) reveal */}
              <ScratchReveal onReveal={reveal} label="Scratch to reveal the secret" foil="#E2BC76">
                <div className="bg-[#fff6e8] px-5 py-7 text-midnight" style={{ backgroundImage: "url(/assets/paper-texture-640.webp)", backgroundSize: "cover" }}>
                  <Sprite name="el-star-gold" sizes="48px" className="twinkle mx-auto h-auto w-9" />
                  <p className="mt-2 text-xs uppercase tracking-[0.3em] text-plum">Surprise party for</p>
                  <p className="mt-1 font-heading text-4xl leading-none text-plum">{honoree}</p>
                </div>
              </ScratchReveal>
            </div>
          )}
          {revealed && (
            <div className="note-in mt-6 grid gap-2 text-center">
              <p className="font-heading text-xl">{formatWeekday(c.eventDate)}, {formatLongDate(c.eventDate)} · {formatTime(c.eventTime)}</p>
              <p className="text-[#ffd9b8]">{c.location}</p>
              <p className="mt-2 text-xs text-ivory/70">Scroll for the countdown and the full secret</p>
            </div>
          )}
          {x(c, "hint") && !broken && <p className="mt-4 text-sm text-ivory/70">{x(c, "hint")}</p>}
        </div>
      </section>

      {revealed && (
        <>
          {/* 3. Announcement + countdown */}
          <section className="px-6 pb-10 pt-14 text-center lg:pt-20">
            <p className="text-xs uppercase tracking-[0.3em] text-[#e2bc76]">The secret is out</p>
            <h2 className="mt-2 font-heading text-[clamp(2.4rem,11vw,5rem)] leading-none"><Unveil text={honoree} /></h2>
            <div className="mt-8"><Countdown date={c.eventDate} time={c.eventTime} tz={tz} /></div>
          </section>

          {/* 4. Personal note */}
          <Reveal as="section" className="mx-5 mx-auto max-w-[1000px] rounded-3xl bg-white/10 p-6 text-center sm:p-10">
            <p className="text-xs uppercase tracking-[0.25em] text-[#ffb8a0]">The secret message</p>
            <p className="mx-auto mt-3 max-w-lg font-heading text-2xl leading-relaxed">{c.message}</p>
            <p className="hand mt-4 text-3xl text-[#e2bc76]">hosted by {c.senderName}</p>
          </Reveal>

          {/* 5. Details */}
          <section className="mx-5 mb-8 mt-5 grid gap-3 text-center sm:grid-cols-3 lg:mx-auto lg:max-w-[1000px]">
            {[["When", `${formatWeekday(c.eventDate)}, ${formatLongDate(c.eventDate)}`], ["Time", formatTime(c.eventTime)], ["Where", c.location]].map(([k, v]) => (
              <div key={k} className="rounded-2xl border border-white/20 px-4 py-5">
                <p className="text-xs uppercase tracking-[0.25em] text-[#ffb8a0]">{k}</p>
                <p className="mt-1 font-heading text-lg">{v}</p>
              </div>
            ))}
            {x(c, "dressCode") && <p className="text-sm text-ivory/75 sm:col-span-3">{x(c, "dressCode")}</p>}
            <div className="flex flex-wrap items-center justify-center gap-3 sm:col-span-3">
              <AddToCalendar className="btn btn-light !min-h-11 !px-5 !py-2 text-sm" title={`Surprise party for ${honoree}`} date={c.eventDate} time={c.eventTime} tz={tz} location={c.location} description="Shh. It's a surprise." />
              <button type="button" onClick={() => setBurst((b) => b + 1)} className="btn btn-gold !min-h-11 !px-5 !py-2 text-sm">More confetti</button>
            </div>
          </section>

          {/* 6. The people who will be there (illustrative sample photos until replaced) */}
          {crowd.length > 0 && (
            <section className="px-5 py-12 sm:px-8 lg:py-20">
              <div className="mx-auto max-w-[1100px]">
                <Reveal className="text-center">
                  <p className="hand text-3xl text-[#ffb8a0]">the whole gang</p>
                  <h2 className="font-heading text-[clamp(1.8rem,4vw,3rem)]"><Unveil text="Everyone is" /> <em className="italic text-[#e2bc76]">in on it</em></h2>
                </Reveal>
                <div className="mt-8 grid gap-5 sm:grid-cols-2">
                  {crowd.map((p, i) => (
                    <ScrollScene key={p.id} className={i % 2 ? "sm:mt-10" : ""}>
                      <Depth depth={i % 2 ? -40 : 40}>
                      <button type="button" onClick={() => lb.open(i)} className="mask-up group relative block aspect-[4/3] w-full overflow-hidden rounded-2xl border border-white/20" style={{ transform: reduced ? undefined : `rotate(${i % 2 ? 0.8 : -0.8}deg)` }}><span className="sr-only">Open photo: </span>
                        <SmartImg src={p.src!} alt="" slot={p} sizes="(min-width:1024px) 540px, 92vw" className="transition-transform duration-700 group-hover:scale-[1.04]" />
                        <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#2a2143]/90 to-transparent" />
                        <span className="hand absolute bottom-2 left-4 text-2xl">{p.caption}</span>
                        {isSample(p) && <SampleTag className="right-2 top-2" />}
                      </button>
                      </Depth>
                    </ScrollScene>
                  ))}
                </div>
              </div>
              <Lightbox photos={crowd} index={lb.index} onClose={lb.close} onIndex={lb.set} />
            </section>
          )}

          {/* 7. Final surprise */}
          <section className="px-6 pb-24 pt-10 text-center">
            {!finale ? (
              <button type="button" onClick={() => { sfx("confetti"); setFinale(true); setBurst((b) => b + 1); }} className="btn btn-gold">One last surprise</button>
            ) : (
              <div className="note-in mx-auto max-w-md" role="status">
                {surprise && (
                  <div className="relative mx-auto mb-6 aspect-[4/5] w-64 overflow-hidden rounded-2xl border-2 border-[#e2bc76] shadow-object sm:w-72">
                    <SmartImg src={surprise.src!} alt={surprise.caption || "The surprise"} slot={surprise} sizes="288px" />
                    {isSample(surprise) && <SampleTag className="left-2 top-2" />}
                  </div>
                )}
                <p className="font-heading text-3xl italic text-[#e2bc76]">Remember: act surprised. And bring your biggest smile.</p>
              </div>
            )}
            <div className="mt-8"><button type="button" onClick={() => { scene.replay(); setRevealed(false); setFinale(false); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="btn btn-light !min-h-11 !px-5 !py-2 text-sm">Replay</button></div>
          </section>
        </>
      )}
    </div>
  );
}
