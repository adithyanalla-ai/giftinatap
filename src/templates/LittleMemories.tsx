"use client";

import { useEffect, useRef, useState } from "react";
import { Sprite } from "@/components/ui/Art";
import { PolaroidFrame } from "@/components/experience/PolaroidFrame";
import { ScrapbookViewer } from "@/components/experience/ScrapbookViewer";
import { parseSchedule } from "@/lib/format";
import { accentVars, x, type TemplateProps } from "./shared";
import { Lightbox, useLightbox, usePhotos } from "./media";

export function LittleMemories({ content: c }: TemplateProps) {
  const notes = [x(c, "note1"), x(c, "note2"), x(c, "note3")];
  const timeline = parseSchedule(x(c, "timeline"));
  const photos = usePhotos(c); // only slots that hold an image: no empty frames
  const lb = useLightbox();
  /* Desktop only: a short sticky track turns the pages as you scroll. Buttons, swipe and keys keep working; phones scroll normally. */
  const track = useRef<HTMLDivElement>(null);
  const [syncPage, setSyncPage] = useState<number | null>(null);
  const pageCount = useRef(0);
  const tilts: [number, number][] = [[-3, 2.5], [2, -2.5], [-2, 3]];
  const titles = ["the first pages", "little things", "and then some", "more of us"];
  const pair = (idx: number[], tilt: [number, number]) => (
    <div className={`grid h-full content-center gap-3 ${idx.length > 1 ? "grid-cols-2 items-start" : "mx-auto w-[70%] grid-cols-1"}`}>
      {idx.map((n, k) => <div key={photos[n]!.id} className={`emerge ${k === 1 ? "mt-[22%]" : ""}`} style={{ animationDelay: `${k * 160}ms` }}><PolaroidFrame photo={photos[n]!} note={notes[n % 3] || undefined} rotate={tilt[k]} onExpand={() => lb.open(n)} /></div>)}
    </div>
  );

  const pages: React.ReactNode[] = [];
  for (let k = 0, pg = 0; k < photos.length; k += 2, pg++) {
    const idx = [k, k + 1].filter((n) => n < photos.length);
    pages.push(<div key={`p${k}`} className="flex h-full flex-col justify-between gap-3"><p className="hand text-center text-xl text-plum/80">{titles[pg % titles.length]}</p>{pair(idx, tilts[pg % tilts.length]!)}<p className="text-center text-[0.7rem] text-charcoal/75">Tap a photo to read the note behind it</p></div>);
    if (pg === 0 && timeline.length > 0) pages.push(
      <div key="t" className="flex h-full flex-col justify-center">
        <p className="hand text-center text-xl text-plum/80">our timeline</p>
        <ol className="mx-auto mt-3 max-w-[18rem] space-y-3 text-left text-sm text-charcoal/85">
          {timeline.map((t) => <li key={t.what} className="border-l-2 border-gold pl-3"><span className="hand text-lg text-plum">{t.when}</span> {t.what}</li>)}
        </ol>
      </div>,
    );
  }
  if (photos.length === 0 && timeline.length > 0) pages.push(
    <div key="t" className="flex h-full flex-col justify-center">
      <p className="hand text-center text-xl text-plum/80">our timeline</p>
      <ol className="mx-auto mt-3 max-w-[18rem] space-y-3 text-left text-sm text-charcoal/85">
        {timeline.map((t) => <li key={t.what} className="border-l-2 border-gold pl-3"><span className="hand text-lg text-plum">{t.when}</span> {t.what}</li>)}
      </ol>
    </div>,
  );
  pages.push(
    <div key="l" className="flex h-full flex-col justify-center">
      <p className="hand text-2xl text-plum">Dear {c.recipientName || "you"},</p>
      <p className="mt-3 font-heading text-[1.02rem] leading-relaxed text-midnight">{c.message}</p>
      <p className="hand mt-4 text-2xl text-plum">{c.senderName ? `with love, ${c.senderName}` : "with love"}</p>
      {x(c, "closing") && <p className="mt-4 border-t border-gold/50 pt-3 text-center font-heading text-lg italic text-plum">{x(c, "closing")}</p>}
    </div>,
  );

  pageCount.current = pages.length;
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const win = el.ownerDocument.defaultView ?? window;
    if (win.matchMedia("(prefers-reduced-motion: reduce)").matches || !win.matchMedia("(min-width: 1024px)").matches) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const span = r.height - win.innerHeight;
      if (span <= 0) return;
      const p = Math.min(0.999, Math.max(0, -r.top / span));
      setSyncPage(Math.floor(p * pageCount.current));
    };
    const on = () => { if (!raf) raf = win.requestAnimationFrame(update); };
    win.addEventListener("scroll", on, { passive: true });
    return () => { win.removeEventListener("scroll", on); if (raf) win.cancelAnimationFrame(raf); };
  }, []);

  return (
    <div className="min-h-[100dvh] px-5 py-12 text-midnight lg:py-20" style={{ ...accentVars(c.accent), background: "linear-gradient(180deg,#fff3ea,#f6e4ea 60%,#ece4f8)" }}>
      <div className="mx-auto max-w-xl text-center">
        <p className="hand text-3xl text-[var(--accent)]">for {c.recipientName || "you"}</p>
        <h1 className="mt-1 text-[clamp(2.4rem,10vw,4rem)] font-medium leading-none">Our little <em className="italic text-[var(--accent)]">memories</em></h1>
        <p className="mt-3 text-sm text-charcoal/80">Open the book. Turn the pages. Flip a photo.</p>
      </div>
      <div ref={track} className="relative mt-10 lg:mt-6" style={{ ["--track" as string]: `${pages.length * 40 + 60}vh` }}>
       <div className="lg:sticky lg:top-6 lg:flex lg:min-h-[calc(100vh-3rem)] lg:items-center">
        <div className="relative w-full">
        <Sprite name="el-flower-lavender" sizes="60px" className="float pointer-events-none absolute -left-1 top-4 w-10" />
        <ScrapbookViewer pages={pages} title={`Our little memories`} subtitle={`for ${c.recipientName || "you"}`} sizeClass="max-w-[460px] lg:max-w-[560px]" syncPage={syncPage} />
        </div>
       </div>
        <Lightbox photos={photos} index={lb.index} onClose={lb.close} onIndex={lb.set} />
      </div>
    </div>
  );
}
