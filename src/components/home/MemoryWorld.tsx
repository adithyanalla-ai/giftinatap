"use client";

import Image from "next/image";
import { Reveal } from "@/components/ui/Reveal";
import { PolaroidFrame } from "@/components/experience/PolaroidFrame";
import { ScrapbookViewer } from "@/components/experience/ScrapbookViewer";
import { useInView } from "@/components/ui/hooks";
import { FilterLink } from "./FilterLink";

const photo = (id: string, caption: string, f: string) => ({ id, caption, src: `/samples/${f}.webp`, sampleSrc: `/samples/${f}.webp` });

const PAGES = [
  <div key="p1" className="relative h-full">
    <p className="hand text-center text-xl text-plum/80">the first chapter</p>
    <div className="absolute left-[2%] top-[11%] w-[62%]"><PolaroidFrame photo={photo("a", "Monsoon walk", "moon-hill")} note="We shared one umbrella and two cups of chai." rotate={-4} /></div>
    <div className="absolute right-[0%] top-[44%] w-[60%]"><PolaroidFrame photo={photo("b", "Road trip", "lanterns")} note="The playlist broke at kilometre ten. We sang the rest." rotate={3.5} /></div>
    <p className="absolute inset-x-0 bottom-0 text-center text-[0.7rem] text-charcoal/55">Tap a photo to read its hidden note</p>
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
  <div key="p3" className="flex h-full flex-col justify-center gap-[4%]">
    <p className="hand text-center text-xl text-plum/80">festival evening</p>
    <div className="mx-auto w-[88%]"><PolaroidFrame photo={photo("c", "Just us, being us", "frames")} note="Keep this one forever." rotate={-2} /></div>
    <p className="hand text-center text-lg text-plum/80">tap it, there is a note</p>
  </div>,
  <div key="p4" className="flex h-full flex-col justify-center text-center">
    <p className="hand text-2xl text-plum">Dear you,</p>
    <p className="mx-auto mt-3 max-w-[16rem] font-heading text-lg italic leading-snug text-midnight">Thank you for being in so many of my favourite memories.</p>
    <p className="hand mt-4 text-xl text-plum/80">with love</p>
  </div>,
];

export function MemoryWorld() {
  const [ref, inView] = useInView<HTMLElement>({ threshold: 0.05 });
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
            <p className="mt-4 text-sm text-charcoal/60">The photographs shown are sample artwork, not customer memories. Yours will hold your own.</p>
            <div className="mt-8">
              <FilterLink occasion="friendship" className="btn btn-primary">Create a Memory Experience</FilterLink>
            </div>
          </Reveal>
        </div>
        <div className="relative">
          <ScrapbookViewer pages={PAGES} title="Our little memories" subtitle="for someone special" />
        </div>
      </div>
    </section>
  );
}
