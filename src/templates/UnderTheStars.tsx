"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { Art } from "@/components/ui/Art";
import { Reveal } from "@/components/ui/Reveal";
import { parseDate } from "@/lib/format";
import { Confetti, x, type TemplateProps } from "./shared";

export function UnderTheStars({ content: c }: TemplateProps) {
  const [started, setStarted] = useState(false);
  const [lit, setLit] = useState<number[]>([]);
  const [msg, setMsg] = useState("");
  const [final, setFinal] = useState(0);
  const [days, setDays] = useState<number | null>(null);
  const lanterns = [x(c, "lantern1"), x(c, "lantern2"), x(c, "lantern3")];
  const memories = [x(c, "memory1"), x(c, "memory2"), x(c, "memory3")].filter(Boolean);

  useEffect(() => {
    const d = parseDate(c.eventDate);
    setDays(d ? Math.max(0, Math.floor((Date.now() - d.getTime()) / 86400000)) : null);
  }, [c.eventDate]);

  return (
    <div className="on-dark min-h-full bg-midnight text-ivory">
      <Confetti burst={final} />
      <section className="relative flex min-h-[100svh] flex-col items-center justify-center overflow-hidden px-6 text-center">
        <Image src="/assets/world-romantic.webp" alt="" fill priority sizes="100vw" className="object-cover opacity-70" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-midnight/60 via-transparent to-midnight" />
        <div className="relative">
          <p className="hand text-3xl text-[#e2bc76]">for {c.recipientName || "you"}</p>
          <h1 className="mt-3 text-[clamp(2.6rem,11vw,5.5rem)] font-medium leading-[1.02]">Under the <em className="italic text-[#e2bc76]">stars</em></h1>
          {!started ? (
            <button type="button" onClick={() => setStarted(true)} className="btn btn-gold mt-10">Begin</button>
          ) : (
            <p className="mt-8 text-sm text-ivory/80 hint-bob">Scroll down gently</p>
          )}
        </div>
      </section>

      {started && (
        <>
          <section className="px-6 py-20 text-center">
            <h2 className="text-3xl font-medium sm:text-4xl">Light a lantern</h2>
            <div className="mx-auto mt-10 flex max-w-md justify-around">
              {lanterns.map((m, i) => (
                <button key={i} type="button" aria-pressed={lit.includes(i)} aria-label={`Lantern ${i + 1}`} onClick={() => { setLit((l) => [...new Set([...l, i])]); setMsg(m || "Thinking of you."); }} className="float w-[28%]" style={{ ["--delay" as string]: `${-i * 2}s`, ["--amp" as string]: "10px" }}>
                  <span className="block transition-[filter,transform] duration-1000" style={{ filter: lit.includes(i) ? "brightness(1.2) drop-shadow(0 0 20px rgba(255,200,120,.9))" : "brightness(.6)", transform: lit.includes(i) ? "translateY(-14px)" : "none" }}>
                    <Art asset="lantern" alt="" sizes="140px" className="h-auto w-full" />
                  </span>
                </button>
              ))}
            </div>
            <p role="status" className="mx-auto mt-10 min-h-[5rem] max-w-md font-heading text-2xl italic">{msg || "Tap a lantern to read what it carries."}</p>
          </section>

          {days !== null && (
            <Reveal as="section" className="px-6 py-10 text-center">
              <p className="font-heading text-6xl text-[#e2bc76]">{days.toLocaleString("en-IN")}</p>
              <p className="mt-1 text-sm uppercase tracking-[0.25em] text-ivory/70">days since we began</p>
            </Reveal>
          )}

          <Reveal as="section" className="px-6 py-20">
            <div className="mx-auto max-w-lg rounded-md bg-[#fff6e8] p-8 text-midnight shadow-object" style={{ backgroundImage: "url(/assets/paper-texture-640.webp)", backgroundSize: "cover" }}>
              <p className="hand text-3xl text-plum">Dear {c.recipientName},</p>
              <p className="mt-4 whitespace-pre-line font-heading text-lg leading-relaxed">{c.message}</p>
              <p className="hand mt-6 text-3xl text-plum">Yours, {c.senderName}</p>
            </div>
          </Reveal>

          {memories.length > 0 && (
            <section className="px-6 py-10">
              <h2 className="text-center text-3xl font-medium">Moments I keep</h2>
              <ul className="mx-auto mt-8 max-w-md space-y-4">
                {memories.map((m, i) => (
                  <li key={i} className="flex gap-4 rounded-2xl border border-white/15 px-5 py-4"><span className="font-heading text-[#e2bc76]">{String(i + 1).padStart(2, "0")}</span><span>{m}</span></li>
                ))}
              </ul>
            </section>
          )}

          <section className="px-6 py-24 text-center">
            <button type="button" onClick={() => setFinal((n) => n + 1)} className="btn btn-gold">One more surprise</button>
            {final > 0 && <p className="mx-auto mt-8 max-w-md font-heading text-3xl italic text-[#e2bc76]">{x(c, "finalLine", "Forever starts tonight.")}</p>}
          </section>
        </>
      )}
    </div>
  );
}
