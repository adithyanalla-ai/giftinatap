"use client";

import { sfx } from "@/lib/sound";
import { useEffect, useRef, useState } from "react";
import { useScene } from "@/components/experience/useScene";
import { usePrefersReducedMotion } from "@/components/ui/hooks";
import { Sprite } from "@/components/ui/Art";
import { Reveal } from "@/components/ui/Reveal";
import { Env } from "@/components/scene/Env";
import { CHEST, v5 } from "@/lib/v5";
import { formatLongDate, formatTime, formatWeekday } from "@/lib/format";
import { AddToCalendar, Confetti, Countdown, RsvpForm, RsvpSampleNote, accentVars, x, type TemplateProps } from "./shared";
import { Depth, ScrollScene, Unveil } from "@/components/scroll";
import { Lightbox, SampleTag, SmartImg, isSample, useLightbox, usePhotos } from "./media";

export function SecretCelebration({ content: c }: TemplateProps) {
  const reduced = usePrefersReducedMotion();
  const [revealed, setRevealed] = useState(false); // chest open
  const scene = useScene({ anticipate: 260, opening: 2700, reduced, onPhase: (p) => { if (p === "revealed") { setRevealed(true); setBurst((b) => b + 1); sfx("confetti"); }  } });
  const broken = scene.phase === "opening" || scene.phase === "revealed";
  const [lidOpen, setLidOpen] = useState(false);
  const chestState = scene.phase === "revealed" || lidOpen ? "open" : scene.phase === "opening" ? "opening" : scene.phase === "anticipating" ? "anticipating" : "locked";
  const lidTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(lidTimer.current), []);
  const unlock = () => { sfx("key"); window.setTimeout(() => sfx("chest"), 1750); scene.start(); if (!reduced) lidTimer.current = window.setTimeout(() => setLidOpen(true), 260 + 1750); };
  const [burst, setBurst] = useState(0);
  const [finale, setFinale] = useState(false);
  const lb = useLightbox();
  const photos = usePhotos(c);
  const surprise = photos.length > 2 ? photos[photos.length - 1] : undefined; // the last photo is the surprise gift
  const crowd = surprise ? photos.slice(0, -1) : photos;
  const tz = x(c, "timezone") || undefined;
  const honoree = x(c, "honoree", "Someone special");

  return (
    <div className="on-dark min-h-[100dvh] bg-[#2a2143] text-ivory" style={accentVars(c.accent)}>
      <Confetti burst={burst} />

      {/* 1. The locked chest in the mystery room */}
      <section className="relative isolate flex min-h-[100svh] flex-col items-center overflow-hidden px-5 pb-28 pt-20 text-center sm:pt-24" data-scene-phase={scene.phase}>
        <Env name="secret" priority position="50% 55%" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-[#1d1530]/70 via-transparent to-[#1d1530]/55" />
        <div className="relative w-full max-w-xl">
          <p className="hand text-3xl text-[#ffb8a0]">psst, {c.recipientName || "you"}…</p>
          <h1 className="mt-2 text-[clamp(2.2rem,9vw,4.2rem)] font-medium leading-[1.02]">You are invited to a <em className="italic text-[#e2bc76]">secret.</em></h1>
          {x(c, "hint") && !broken && <p className="mt-3 text-sm text-ivory/80">{x(c, "hint")}</p>}
        </div>

        <div className="relative mt-auto w-full max-w-[560px] pt-[min(34vw,190px)]">
          <div className="v5-stage relative mx-auto w-full" style={{ aspectRatio: `${CHEST.w} / ${CHEST.h}` }} data-chest={chestState}>
            {/* soft contact shadow */}
            <div aria-hidden className="absolute inset-x-[6%] -bottom-[3%] h-[10%] rounded-[50%] bg-black/45 blur-xl" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={v5("chest-base")} alt="" aria-hidden draggable={false} className="v5-layer" width={CHEST.w} height={CHEST.h} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={v5("chest-glow")} alt="" aria-hidden draggable={false} className="v5-layer chest-glow" style={{ left: "17%", top: "-30%", width: "62%", height: "auto" }} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={v5("chest-lid")} alt="" aria-hidden draggable={false} className="v5-layer chest-lid" width={CHEST.w} height={CHEST.h} />
            <div className="chest-key-pos" aria-hidden>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={v5("key")} alt="" draggable={false} className={`h-full w-full drop-shadow-[0_10px_14px_rgba(0,0,0,0.5)] ${chestState === "locked" && !reduced ? "float" : ""}`} />
            </div>
            {revealed && (
              <div className="card-rise absolute left-1/2 z-10 w-[min(84%,330px)] rounded-xl bg-[#fff6e8] px-5 py-5 text-midnight shadow-object" style={{ bottom: "56%", backgroundImage: "url(/assets/paper-texture-640.webp)", backgroundSize: "cover" }}>
                <Sprite name="el-star-gold" sizes="40px" className="twinkle mx-auto h-auto w-8" />
                <p className="mt-1 text-[0.68rem] uppercase tracking-[0.3em] text-plum">Surprise party for</p>
                <p className="mt-1 font-heading text-[clamp(1.7rem,7vw,2.6rem)] leading-none text-plum">{honoree}</p>
              </div>
            )}
          </div>
          {!broken ? (
            <div className="mt-5">
              <button type="button" data-intro-gate onClick={unlock} disabled={scene.phase !== "closed"} className="btn btn-gold" aria-label="Unlock the chest with the golden key">Unlock the chest</button>
              <p className="mt-2 text-xs text-ivory/70">Tap the button to turn the key</p>
            </div>
          ) : revealed ? (
            <div className="note-in mt-5 grid gap-1 text-center">
              <p className="font-heading text-xl">{formatWeekday(c.eventDate)}, {formatLongDate(c.eventDate)} · {formatTime(c.eventTime)}</p>
              <p className="text-[#ffd9b8]">{c.location}</p>
              <p className="mt-1 text-xs text-ivory/70">Scroll for the countdown and the full secret</p>
            </div>
          ) : <p className="mt-5 text-sm text-ivory/80" role="status">Unlocking…</p>}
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
            <div className="mt-2 sm:col-span-3" data-testid="secret-rsvp">
              <p className="hand text-2xl text-[#ffb8a0]">are you in?</p>
              <RsvpSampleNote className="mt-1 text-xs text-ivory/60" />
              <div className="mt-3"><RsvpForm tone="dark" accent="#e2bc76" /></div>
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
            <div className="mt-8"><button type="button" onClick={() => { scene.replay(); setRevealed(false); setLidOpen(false); setFinale(false); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="btn btn-light !min-h-11 !px-5 !py-2 text-sm">Replay</button></div>
          </section>
        </>
      )}
    </div>
  );
}
