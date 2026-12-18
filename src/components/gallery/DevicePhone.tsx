"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

interface Props {
  slug: string;
  name: string;
  shots: number;
  /** Cycle automatically while `active` (hover / focus on desktop). */
  active: boolean;
  priority?: boolean;
}

/**
 * Original ivory-and-champagne phone frame holding a swipeable strip of REAL
 * screenshots captured from the template (scripts/capture-previews.js).
 * Touch users swipe (native scroll-snap); pointer users see it cycle on hover/focus.
 */
export function DevicePhone({ slug, name, shots, active, priority }: Props) {
  const strip = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  const goTo = useCallback((i: number) => {
    const el = strip.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, []);

  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const onScroll = () => setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!active) {
      if (strip.current && strip.current.scrollLeft !== 0) goTo(0);
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let i = 0;
    const id = window.setInterval(() => {
      i = (i + 1) % shots;
      goTo(i);
    }, 1700);
    return () => window.clearInterval(id);
  }, [active, shots, goTo]);

  return (
    <div className="relative mx-auto w-[52%] min-w-[140px] max-w-[200px]">
      {/* contact shadow */}
      <span aria-hidden className="absolute -bottom-3 left-[8%] right-[8%] h-5 rounded-[50%] bg-plum/25 blur-[10px]" />
      <div
        className="relative rounded-[2.1rem] p-[7px] shadow-[0_28px_40px_-22px_rgba(36,29,53,0.55),inset_0_0_0_1.5px_rgba(226,188,118,0.7)]"
        style={{ background: "linear-gradient(150deg,#fffaf3,#ecdcc4 55%,#f7ead3)", aspectRatio: "390 / 844" }}
      >
        <div
          ref={strip}
          className="no-scrollbar relative flex h-full w-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden rounded-[1.6rem] bg-midnight"
          role="group"
          aria-roledescription="carousel"
          aria-label={`${name} screenshots`}
          tabIndex={-1}
        >
          {Array.from({ length: shots }, (_, i) => (
            <div key={i} className="relative h-full w-full shrink-0 snap-center" aria-hidden={i !== index}>
              <Image
                src={`/previews/${slug}-${i + 1}.webp`}
                alt={i === 0 ? `Screenshot of the ${name} sample experience` : ""}
                fill
                sizes="(min-width:1024px) 230px, 50vw"
                className="object-cover object-top"
                priority={priority && i === 0}
                loading={priority && i === 0 ? "eager" : "lazy"}
                draggable={false}
              />
            </div>
          ))}
        </div>
        {/* dynamic-island style speaker slot */}
        <span aria-hidden className="pointer-events-none absolute left-1/2 top-[14px] h-[7px] w-[22%] -translate-x-1/2 rounded-full bg-midnight/80" />
      </div>
      <div className="mt-4 flex justify-center gap-1.5" aria-hidden>
        {Array.from({ length: shots }, (_, i) => (
          <span key={i} className={`h-1.5 rounded-full transition-all duration-500 ${i === index ? "w-5 bg-plum" : "w-1.5 bg-plum/30"}`} />
        ))}
      </div>
    </div>
  );
}
