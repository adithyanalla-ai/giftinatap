"use client";

import { Sprite } from "@/components/ui/Art";
import { PolaroidFrame } from "@/components/experience/PolaroidFrame";
import { ScrapbookViewer } from "@/components/experience/ScrapbookViewer";
import { parseSchedule } from "@/lib/format";
import { accentVars, x, type TemplateProps } from "./shared";

export function LittleMemories({ content: c }: TemplateProps) {
  const notes = [x(c, "note1"), x(c, "note2"), x(c, "note3")];
  const timeline = parseSchedule(x(c, "timeline"));
  const photos = c.photos;
  const pair = (a: number, b: number, tilt: [number, number]) => (
    <div className="grid h-full grid-cols-2 content-center gap-3">
      {[a, b].map((n, k) => photos[n] && <PolaroidFrame key={photos[n]!.id} photo={photos[n]!} note={notes[n % 3] || undefined} rotate={tilt[k]} />)}
    </div>
  );

  const pages: React.ReactNode[] = [];
  if (photos.length > 0) pages.push(<div key="a" className="flex h-full flex-col justify-center gap-3"><p className="hand text-center text-xl text-plum/80">the first pages</p>{pair(0, 1, [-3, 2.5])}<p className="text-center text-[0.7rem] text-charcoal/55">Tap a photo to read the note behind it</p></div>);
  if (timeline.length > 0) pages.push(
    <div key="t" className="flex h-full flex-col justify-center">
      <p className="hand text-center text-xl text-plum/80">our timeline</p>
      <ol className="mx-auto mt-3 max-w-[18rem] space-y-3 text-left text-sm text-charcoal/85">
        {timeline.map((t) => <li key={t.what} className="border-l-2 border-gold pl-3"><span className="hand text-lg text-plum">{t.when}</span> {t.what}</li>)}
      </ol>
    </div>,
  );
  if (photos.length > 2) pages.push(<div key="b" className="flex h-full flex-col justify-center gap-3"><p className="hand text-center text-xl text-plum/80">little things</p>{pair(2, 3, [2, -2.5])}</div>);
  if (photos.length > 4) pages.push(<div key="c" className="flex h-full flex-col justify-center gap-3"><p className="hand text-center text-xl text-plum/80">and then some</p>{pair(4, 5, [-2, 3])}</div>);
  pages.push(
    <div key="l" className="flex h-full flex-col justify-center">
      <p className="hand text-2xl text-plum">Dear {c.recipientName || "you"},</p>
      <p className="mt-3 font-heading text-[1.02rem] leading-relaxed text-midnight">{c.message}</p>
      <p className="hand mt-4 text-2xl text-plum">{c.senderName ? `with love, ${c.senderName}` : "with love"}</p>
      {x(c, "closing") && <p className="mt-4 border-t border-gold/50 pt-3 text-center font-heading text-lg italic text-plum">{x(c, "closing")}</p>}
    </div>,
  );

  return (
    <div className="min-h-full px-5 py-16 text-midnight" style={{ ...accentVars(c.accent), background: "linear-gradient(180deg,#fff3ea,#f6e4ea 60%,#ece4f8)" }}>
      <div className="mx-auto max-w-md text-center">
        <p className="hand text-3xl text-[var(--accent)]">for {c.recipientName || "you"}</p>
        <h1 className="mt-1 text-[clamp(2.4rem,10vw,4rem)] font-medium leading-none">Our little <em className="italic text-[var(--accent)]">memories</em></h1>
        <p className="mt-3 text-sm text-charcoal/70">Open the book. Turn the pages. Flip a photo.</p>
      </div>
      <div className="relative mt-10">
        <Sprite name="el-flower-lavender" sizes="60px" className="float pointer-events-none absolute -left-1 top-4 w-10" />
        <ScrapbookViewer pages={pages} title={`Our little memories`} subtitle={`for ${c.recipientName || "you"}`} />
      </div>
    </div>
  );
}
