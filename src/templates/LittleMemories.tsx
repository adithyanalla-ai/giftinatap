"use client";

import { useState } from "react";
import { Reveal } from "@/components/ui/Reveal";
import { Sprite } from "@/components/ui/Art";
import { PhotoFrame, x, type TemplateProps } from "./shared";

export function LittleMemories({ content: c }: TemplateProps) {
  const [flipped, setFlipped] = useState<string[]>([]);
  const [notes, setNotes] = useState<number[]>([]);
  const noteTexts = [x(c, "note1"), x(c, "note2"), x(c, "note3")].filter(Boolean);
  const paper = { backgroundImage: "url(/assets/paper-texture-640.webp)", backgroundSize: "cover" } as const;

  return (
    <div className="min-h-full text-midnight" style={{ ...paper, backgroundColor: "#f8ead8" }}>
      <section className="px-6 pb-10 pt-20 text-center">
        <p className="hand text-3xl text-plum">for {c.recipientName || "you"}</p>
        <h1 className="mt-2 text-[clamp(2.8rem,12vw,5.5rem)] font-medium leading-none">Our little <em className="italic text-plum">memories</em></h1>
        <p className="mt-4 text-sm text-charcoal/70">Tap a photo to read what it remembers.</p>
      </section>

      <section className="mx-auto grid max-w-3xl grid-cols-2 gap-x-4 gap-y-8 px-5 pb-16">
        {c.photos.map((p, i) => {
          const on = flipped.includes(p.id);
          return (
            <Reveal key={p.id} delay={i * 70}>
              <button type="button" aria-pressed={on} aria-label={`${p.caption || "Memory"}: ${on ? "hide" : "show"} the note`} onClick={() => setFlipped((f) => (on ? f.filter((v) => v !== p.id) : [...f, p.id]))} className="relative block w-full bg-white p-2 pb-3 text-left shadow-soft transition-transform active:scale-[0.97]" style={{ transform: `rotate(${[-2.5, 2, 1.5, -2, 2.5, -1.5][i % 6]}deg)` }}>
                <span className="block aspect-[4/5] overflow-hidden">
                  {on ? <span className="flex h-full items-center bg-blush/60 p-3 font-heading text-base italic">{p.caption || "A memory worth keeping."}</span> : <PhotoFrame slot={p} />}
                </span>
                <span className="hand mt-2 block text-xl leading-none text-plum">{on ? "(tap to flip back)" : p.caption}</span>
                <span aria-hidden className="absolute -top-2 left-1/2 h-4 w-12 -translate-x-1/2 -rotate-2 bg-lavender/80" />
              </button>
            </Reveal>
          );
        })}
      </section>

      {noteTexts.length > 0 && (
        <section className="px-6 pb-16 text-center">
          <h2 className="text-3xl font-medium">Hidden notes</h2>
          <div className="mx-auto mt-6 max-w-md space-y-3">
            {noteTexts.map((n, i) => (
              <button key={i} type="button" aria-expanded={notes.includes(i)} onClick={() => setNotes((l) => (l.includes(i) ? l.filter((v) => v !== i) : [...l, i]))} className="flex w-full items-center gap-3 rounded-md border border-dashed border-plum/40 bg-blush/50 px-4 py-3 text-left">
                <Sprite name="el-envelope-mini" sizes="48px" className="h-auto w-9" />
                <span className={`hand text-xl leading-tight ${notes.includes(i) ? "" : "text-charcoal/50"}`}>{notes.includes(i) ? n : "Tap to unfold note " + (i + 1)}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <Reveal as="section" className="px-5 pb-24">
        <div className="mx-auto max-w-lg rotate-[-1deg] bg-[#fffaf1] p-8 shadow-object">
          <p className="hand text-3xl text-plum">Dear {c.recipientName},</p>
          <p className="hand mt-3 text-[1.55rem] leading-snug">{c.message}</p>
          <p className="hand mt-5 text-3xl text-plum">Always, {c.senderName}</p>
        </div>
        {x(c, "closing") && <p className="mt-10 text-center font-heading text-2xl italic text-plum">{x(c, "closing")}</p>}
      </Reveal>
    </div>
  );
}
