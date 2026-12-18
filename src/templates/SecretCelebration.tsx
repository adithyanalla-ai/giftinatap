"use client";

import { useState } from "react";
import { Art, Sprite } from "@/components/ui/Art";
import { formatLongDate, formatTime, formatWeekday } from "@/lib/format";
import { Confetti, Countdown, accentVars, x, type TemplateProps } from "./shared";

export function SecretCelebration({ content: c }: TemplateProps) {
  const [revealed, setRevealed] = useState(false);
  const [burst, setBurst] = useState(0);
  const reveal = () => {
    setRevealed(true);
    setBurst((b) => b + 1);
  };
  return (
    <div className="min-h-full bg-[#2a2143] text-ivory" style={accentVars(c.accent)}>
      <Confetti burst={burst} />
      {!revealed ? (
        <section className="relative flex min-h-[100svh] flex-col items-center justify-center overflow-hidden px-6 text-center">
          <div aria-hidden className="absolute inset-0" style={{ background: "radial-gradient(60% 50% at 50% 40%, #4b3a78, #2a2143 70%)" }} />
          <div className="relative">
            <p className="hand text-3xl text-[#ffb8a0]">psst, {c.recipientName || "you"}…</p>
            <h1 className="mt-3 text-[clamp(2.6rem,11vw,5rem)] font-medium leading-none">You are invited to a <em className="italic text-[#e2bc76]">secret.</em></h1>
            <button type="button" onClick={reveal} className="group mx-auto mt-10 block w-48" aria-label="Tap to reveal the secret">
              <Art asset="bunny" alt="" sizes="192px" priority className="sway h-auto w-full drop-shadow-[0_20px_20px_rgba(0,0,0,0.4)] transition-transform group-active:scale-95" />
            </button>
            <p className="mt-6 inline-block rounded-full border border-white/30 px-5 py-2 text-sm hint-bob">Tap the bunny to reveal</p>
            {x(c, "hint") && <p className="mt-4 text-sm text-ivory/70">{x(c, "hint")}</p>}
          </div>
        </section>
      ) : (
        <>
          <section className="px-6 pb-12 pt-20 text-center">
            <Sprite name="el-star-gold" sizes="48px" className="twinkle mx-auto h-auto w-10" />
            <p className="mt-4 text-xs uppercase tracking-[0.3em] text-[#e2bc76]">Surprise party for</p>
            <h1 className="mt-2 font-heading text-[clamp(3rem,14vw,6rem)] leading-none">{x(c, "honoree", "Someone special")}</h1>
            <div className="mt-8"><Countdown date={c.eventDate} time={c.eventTime} /></div>
          </section>
          <section className="mx-5 rounded-3xl bg-white/10 p-6 text-center">
            <p className="text-xs uppercase tracking-[0.25em] text-[#ffb8a0]">The secret message</p>
            <p className="mx-auto mt-3 max-w-lg font-heading text-2xl leading-relaxed">{c.message}</p>
            <p className="hand mt-4 text-3xl text-[#e2bc76]">hosted by {c.senderName}</p>
          </section>
          <section className="mx-5 mb-16 mt-5 grid gap-3 text-center sm:grid-cols-3">
            {[["When", `${formatWeekday(c.eventDate)}, ${formatLongDate(c.eventDate)}`], ["Time", formatTime(c.eventTime)], ["Where", c.location]].map(([k, v]) => (
              <div key={k} className="rounded-2xl border border-white/20 px-4 py-5">
                <p className="text-xs uppercase tracking-[0.25em] text-[#ffb8a0]">{k}</p>
                <p className="mt-1 font-heading text-lg">{v}</p>
              </div>
            ))}
            {x(c, "dressCode") && <p className="text-sm text-ivory/75 sm:col-span-3">{x(c, "dressCode")}</p>}
            <button type="button" onClick={() => setBurst((b) => b + 1)} className="btn btn-gold mx-auto sm:col-span-3">More confetti</button>
          </section>
        </>
      )}
    </div>
  );
}
