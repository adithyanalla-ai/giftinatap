"use client";

import { PolaroidFrame } from "@/components/experience/PolaroidFrame";
import { BookSpread } from "@/components/experience/BookSpread";
import { Env } from "@/components/scene/Env";
import { parseSchedule } from "@/lib/format";
import { accentVars, x, type TemplateProps } from "./shared";
import { Lightbox, useLightbox, usePhotos } from "./media";

export function LittleMemories({ content: c }: TemplateProps) {
  const notes = [x(c, "note1"), x(c, "note2"), x(c, "note3")];
  const timeline = parseSchedule(x(c, "timeline"));
  const photos = usePhotos(c); // only slots that hold an image: no empty frames
  const lb = useLightbox();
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
    <div key="l" className="flex min-h-full flex-col justify-center py-2">
      <p className="hand text-2xl text-plum">Dear {c.recipientName || "you"},</p>
      <p className="mt-3 break-words font-heading text-[1rem] leading-relaxed text-midnight">{c.message}</p>
      <p className="hand mt-4 text-2xl text-plum">{c.senderName ? `with love, ${c.senderName}` : "with love"}</p>
      {x(c, "closing") && <p className="mt-4 border-t border-gold/50 pt-3 text-center font-heading text-lg italic text-plum">{x(c, "closing")}</p>}
    </div>,
  );

  return (
    <div className="relative isolate min-h-[100dvh] overflow-hidden px-4 pb-28 pt-12 text-midnight lg:pt-16" style={accentVars(c.accent)}>
      <Env name="memory" priority position="50% 40%" />
      <div className="mx-auto max-w-xl rounded-3xl bg-[#fff6ee]/80 px-5 py-4 text-center shadow-soft backdrop-blur-sm">
        <p className="hand text-3xl text-[var(--accent)]">for {c.recipientName || "you"}</p>
        <h1 className="mt-1 text-[clamp(2.4rem,10vw,4rem)] font-medium leading-none">Our little <em className="italic text-[var(--accent)]">memories</em></h1>
        <p className="mt-3 text-sm text-charcoal/85">Open the book. Turn the pages. Flip a photo.</p>
      </div>
      <div className="mt-8">
        <BookSpread pages={pages} title="Our little memories" subtitle={`for ${c.recipientName || "you"}`} />
      </div>
      <Lightbox photos={photos} index={lb.index} onClose={lb.close} onIndex={lb.set} />
    </div>
  );
}
