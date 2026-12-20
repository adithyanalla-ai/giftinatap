"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import films from "../../../public/previews/films.json";
import taps from "../../../public/previews/taps.json";
import { usePrefersReducedMotion } from "@/components/ui/hooks";

interface Props {
  slug: string;
  name: string;
  shots: number;
  /** True while this card's animated preview is playing. Only one card plays at a time (the parent enforces it). */
  playing: boolean;
  onPlay: () => void;
  onStop: () => void;
  priority?: boolean;
}

/**
 * Original ivory-and-champagne phone frame holding a swipeable strip of REAL
 * screenshots captured from the template (scripts/capture-previews.js).
 * Touch users swipe (native scroll-snap); pointer users see it cycle on hover/focus.
 */
export function DevicePhone({ slug, name, shots, playing, onPlay, onStop, priority }: Props) {
  const film = (films as Record<string, { tiles: number }>)[slug];
  const reduced = usePrefersReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const tap = (taps as Record<string, { frames: number; w: number; h: number }>)[slug];
  const [tapDone, setTapDone] = useState(false);
  useEffect(() => { if (!playing) setTapDone(false); }, [playing]);
  const tapSeconds = tap ? tap.frames * 0.5 : 0;
  const seconds = film ? Math.min(12, 3.2 + film.tiles * 1.25) : 0;
  const strip = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const onScroll = () => setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  // Pause (stop) whenever the card leaves the viewport.
  useEffect(() => {
    const el = root.current;
    if (!el || !playing) return;
    const io = new IntersectionObserver(([e]) => { if (e && !e.isIntersecting) onStop(); }, { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, [playing, onStop]);

  return (
    <div ref={root} className="relative mx-auto w-[52%] min-w-[140px] max-w-[200px]">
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
          tabIndex={0}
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
        {/* Animated preview: real captured screens of the actual sample, scrolled like a recipient would */}
        {tap && playing && !reduced && !tapDone && (
          <div className="pointer-events-none absolute inset-[7px] overflow-hidden rounded-[1.6rem] bg-midnight" onAnimationEnd={() => setTapDone(true)} aria-hidden>
            {/* The real tap: closed, tapped, opening, opened, then a second interaction (flip-book of the actual sample) */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/previews/${slug}-tap.webp`} alt="" className="block w-full" draggable={false} style={{ animation: `tap-flip ${tapSeconds}s steps(${Math.max(1, tap.frames - 1)}, end) both`, ["--tap-end" as string]: `${-((tap.frames - 1) / tap.frames) * 100}%` }} />
          </div>
        )}
        {film && playing && !reduced && (!tap || tapDone) && (
          <div className="pointer-events-none absolute inset-[7px] overflow-hidden rounded-[1.6rem] bg-midnight" style={{ animation: `film-fade ${seconds}s linear both` }} onAnimationEnd={onStop} aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/previews/${slug}-film.webp`} alt="" className="block w-full" draggable={false} style={{ animation: `film-scroll ${seconds}s cubic-bezier(.45,.05,.3,1) both`, ["--film-end" as string]: `${-((film.tiles - 1) / film.tiles) * 100}%` }} />
          </div>
        )}
        {film && !reduced && (
          <button type="button" onClick={playing ? onStop : onPlay} aria-pressed={playing} className="absolute inset-x-[16%] bottom-5 z-10 flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-ivory/95 px-3 text-xs font-medium text-plum shadow-soft">
            <span aria-hidden>{playing ? "■" : "▶"}</span>{playing ? "Stop" : "Play preview"}<span className="sr-only"> of {name}</span>
          </button>
        )}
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
