"use client";

import { useEffect, useRef, useState } from "react";
import { DUO, SHEETS, frameSrc, type CharacterSource, type SheetKey } from "@/lib/characters";

export type Motion = "breathe" | "bob" | "hop" | "sway" | "none";

interface Props {
  source: CharacterSource;
  /** Controlled pose: index into `poses` (pose sources only). Overrides the automatic cycle. */
  step?: number;
  /** CSS width (any unit). Height follows the artwork's real aspect ratio, so characters are never stretched. */
  width?: string;
  motion?: Motion;
  /** Horizontal entrance from a side; plays once when the character first scrolls into view. */
  enter?: "left" | "right" | "up" | "pop" | "none";
  flip?: boolean;
  className?: string;
  priority?: boolean;
  /** Decorative characters are hidden from assistive tech. */
  decorative?: boolean;
  alt?: string;
}

const useReduced = () => {
  const [r, setR] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    const f = () => setR(m.matches);
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return r;
};

/**
 * Reusable character. Poses cross-fade through REAL artwork frames; life comes from secondary motion only
 * (breathing, bobbing, a hop, a gentle sway) on the whole figure. No limb is ever warped or stretched.
 * Frames cycle only while the character is on screen and the page is visible; reduced motion shows one still pose.
 * A missing frame hides the figure instead of showing a broken image.
 */
export function Character({ source, step, width = "12rem", motion = "breathe", enter = "none", flip = false, className = "", priority = false, decorative = false, alt }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const reduced = useReduced();
  const [seen, setSeen] = useState(enter === "none");
  const [visible, setVisible] = useState(false);
  const [tick, setTick] = useState(0);
  const [failed, setFailed] = useState(false);
  /** Frames start downloading when the figure is within ~1.5 screens, so the cycle never reaches an unloaded pose. */
  const [near, setNear] = useState(priority);
  const [loaded, setLoaded] = useState<ReadonlySet<number>>(() => new Set());
  const shown = useRef(0);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") { setNear(true); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: "1200px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Images that finished loading before React hydrated never fire onLoad for us: pick them up from the DOM.
  useEffect(() => {
    const done = new Set<number>();
    box.current?.querySelectorAll<HTMLImageElement>("img.char-frame").forEach((im, i) => { if (im.complete && im.naturalWidth > 0) done.add(i); });
    if (done.size) setLoaded((l) => (done.size === 0 || [...done].every((i) => l.has(i)) ? l : new Set([...l, ...done])));
  }, [near]);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") { setSeen(true); setVisible(true); return; }
    const io = new IntersectionObserver((es) => {
      for (const e of es) { setVisible(e.isIntersecting); if (e.isIntersecting) setSeen(true); }
    }, { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const poses = source.kind === "pose" ? source.poses : [0];
  const interval = source.kind === "pose" ? source.interval ?? 650 : 0;
  const auto = source.kind === "pose" && step === undefined && poses.length > 1 && visible && !reduced;
  useEffect(() => {
    if (!auto) return;
    const doc = box.current?.ownerDocument;
    const id = window.setInterval(() => { if (!doc?.hidden) setTick((t) => t + 1); }, interval);
    return () => window.clearInterval(id);
  }, [auto, interval]);

  let w = 1, h = 1, label = alt ?? "";
  if (source.kind === "pose") { w = SHEETS[source.sheet].w; h = SHEETS[source.sheet].h; label = alt ?? SHEETS[source.sheet].label; }
  else { w = source.w; h = source.h; label = alt ?? source.alt; }
  if (failed) return null;

  const wanted = step !== undefined ? Math.min(step, poses.length - 1) : reduced ? 0 : tick % poses.length;
  // Never show a pose whose image has not arrived: keep the last shown one (the first pose is always allowed so the figure appears).
  const idx = loaded.has(wanted) || wanted === 0 ? wanted : shown.current;
  shown.current = idx;
  const cls = `char char-${motion} ${visible ? "" : "char-paused"}`;
  const entr = `${seen && !reduced && enter !== "none" ? `char-in-${enter}` : ""} ${enter !== "none" && !seen ? "opacity-0" : ""}`;
  const a11y = decorative ? { "aria-hidden": true as const } : { role: "img" as const, "aria-label": label };

  return (
    <div ref={box} className={`relative ${entr} ${className}`} style={{ width, maxWidth: "100%", aspectRatio: `${w} / ${h}`, transform: flip ? "scaleX(-1)" : undefined }} {...a11y}>
      <div className={`absolute inset-0 ${cls}`}>
        {source.kind === "pose" && poses.map((p, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={`${i}-${p}`} src={frameSrc(source.sheet, p)} alt="" draggable={false} decoding="async" loading={priority || near || i === idx ? "eager" : "lazy"} fetchPriority={priority && i === 0 ? "high" : undefined}
            onLoad={() => setLoaded((l) => (l.has(i) ? l : new Set(l).add(i)))} onError={() => setFailed(true)}
            className="char-frame absolute inset-0 h-full w-full select-none object-contain" style={{ opacity: i === idx ? 1 : 0, ...(step !== undefined ? { transition: "none" } : null) }} />
        ))}
        {source.kind === "image" && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={source.src} alt="" draggable={false} decoding="async" onError={() => setFailed(true)} className="absolute inset-0 h-full w-full select-none object-contain" />
        )}
        {source.kind === "video" && (
          <video src={source.src} poster={source.poster} muted playsInline loop autoPlay={!reduced && visible} className="absolute inset-0 h-full w-full object-contain" aria-hidden />
        )}
      </div>
    </div>
  );
}

/** Convenience wrappers for the two portraits from the master reference sheet. */
export function Portrait({ who, width = "9rem", className = "", motion = "breathe", decorative = false }: { who: "bear" | "panda"; width?: string; className?: string; motion?: Motion; decorative?: boolean }) {
  const d = DUO[who];
  return <Character source={{ kind: "image", src: d.src, w: d.w, h: d.h, alt: d.alt }} width={width} className={className} motion={motion} decorative={decorative} />;
}

export const pose = (sheet: SheetKey, poses: number[], interval?: number): CharacterSource => ({ kind: "pose", sheet, poses, interval });
