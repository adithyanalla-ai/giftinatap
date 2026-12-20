"use client";

import Image from "next/image";
import { useState } from "react";
import { Reveal } from "@/components/ui/Reveal";
import { PolaroidFrame } from "@/components/experience/PolaroidFrame";
import { ScrollScene } from "@/components/scroll";
import { ScrapbookViewer } from "@/components/experience/ScrapbookViewer";
import { useInView } from "@/components/ui/hooks";
import { Lightbox } from "@/templates/media";
import { FilterLink } from "./FilterLink";

const photo = (id: string, caption: string, f: string) => ({ id, caption, src: `/assets/v25/${f}.webp`, sampleSrc: `/assets/v25/${f}.webp` });
// Fictional AI-generated sample people: demonstration artwork only, never real customers.
const PH = [
  photo("a", "Where it all began", "memory-first-date"),
  photo("b", "Our first adventure", "memory-road-trip"),
  photo("c", "The little moments", "memory-rain-walk"),
  photo("d", "My favourite place is with you", "memory-sunset"),
];

const PAGES = (open: (i: number) => void) => [
  <div key="p1" className="relative h-full">
    <p className="hand text-center text-xl text-plum/80">the first chapter</p>
    <div className="absolute left-[2%] top-[11%] w-[62%]"><PolaroidFrame photo={PH[0]!} note="We shared one umbrella and two cups of chai." rotate={-4} onExpand={() => open(0)} /></div>
    <div className="absolute right-[0%] top-[44%] w-[60%]"><PolaroidFrame photo={PH[1]!} note="The playlist broke at kilometre ten. We sang the rest." rotate={3.5} onExpand={() => open(1)} /></div>
    <p className="absolute inset-x-0 bottom-0 text-center text-[0.7rem] text-charcoal/75">Tap a photo to read its hidden note</p>
  </div>,
  <div key="p2" className="flex h-full flex-col justify-center text-center">
    <p className="hand text-xl text-plum/80">little things</p>
    <h4 className="mt-1 font-heading text-2xl leading-tight text-midnight">The ones we <em className="text-plum">kept.</em></h4>
    <ul className="mx-auto mt-4 max-w-[17rem] space-y-3 text-left text-sm text-charcoal/80">
      <li className="border-l-2 border-gold pl-3"><span className="hand text-lg text-plum">2019</span> Four hours on the phone about nothing.</li>
      <li className="border-l-2 border-gold pl-3"><span className="hand text-lg text-plum">2021</span> Matching outfits, by accident.</li>
      <li className="border-l-2 border-gold pl-3"><span className="hand text-lg text-plum">2024</span> Still here. Still laughing.</li>
    </ul>
  </div>,
  <div key="p3" className="relative h-full">
    <p className="hand text-center text-xl text-plum/80">rainy days and sunsets</p>
    <div className="absolute left-[0%] top-[11%] w-[58%]"><PolaroidFrame photo={PH[2]!} note="Rain, umbrella, no plan. Perfect." rotate={3} onExpand={() => open(2)} /></div>
    <div className="absolute right-[0%] top-[46%] w-[58%]"><PolaroidFrame photo={PH[3]!} note="Keep this one forever." rotate={-3} onExpand={() => open(3)} /></div>
  </div>,
  <div key="p4" className="flex h-full flex-col justify-center text-center">
    <p className="hand text-2xl text-plum">Dear you,</p>
    <p className="mx-auto mt-3 max-w-[16rem] font-heading text-lg italic leading-snug text-midnight">Thank you for being in so many of my favourite memories.</p>
    <p className="hand mt-4 text-xl text-plum/80">with love</p>
  </div>,
];

export function MemoryWorld() {
  const [ref, inView] = useInView<HTMLElement>({ threshold: 0.05 });
  const [lbIdx, setLbIdx] = useState<number | null>(null);
  return (
    <section
      id="memories"
      ref={ref}
      data-paused={inView ? "false" : "true"}
      aria-labelledby="memory-title"
      className="relative isolate overflow-hidden px-5 py-20 sm:px-8 sm:py-28"
      style={{ background: "linear-gradient(180deg,#ece4f8 0%, #f6e4ea 40%, #fff0e6 100%)" }}
    >
      {/* Memory World artwork as blurred atmosphere, masked at every edge */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 opacity-50" style={{ WebkitMaskImage: "radial-gradient(70% 70% at 30% 50%, #000 15%, transparent 75%)", maskImage: "radial-gradient(70% 70% at 30% 50%, #000 15%, transparent 75%)" }}>
        <Image src="/assets/world-memory-640.webp" alt="" fill sizes="100vw" className="object-cover blur-2xl" />
      </div>
      <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[1fr_0.9fr] lg:gap-16">
        <div className="max-w-xl">
          <Reveal>
            <p className="text-[0.78rem] font-medium uppercase tracking-[0.22em] text-plum/75">Memory World</p>
            <h2 id="memory-title" className="mt-3 text-4xl font-medium leading-[1.04] text-midnight sm:text-5xl lg:text-[3.3rem]">
              Little moments. <em className="italic text-plum">Memories forever.</em>
            </h2>
            <p className="mt-5 text-base text-charcoal/75 sm:text-lg">
              A scrapbook you can really hold: open the cover, turn the pages, flip a photo to find the note someone hid behind it.
            </p>
            <p className="mt-4 text-sm text-charcoal/75">The photographs shown are sample artwork, not customer memories. Yours will hold your own.</p>
            <div className="mt-8">
              <FilterLink occasion="friendship" className="btn btn-primary">Create a Memory Experience</FilterLink>
            </div>
          </Reveal>
        </div>
        <ScrollScene className="relative">
          <div className="cam-soft"><ScrapbookViewer pages={PAGES(setLbIdx)} title="Our little memories" subtitle="for someone special" sizeClass="max-w-[460px] lg:max-w-[560px]" /></div>
          <Lightbox photos={PH} index={lbIdx} onClose={() => setLbIdx(null)} onIndex={setLbIdx} />
        </ScrollScene>
      </div>
    </section>
  );
}
