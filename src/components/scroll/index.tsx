"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { registerScroll } from "./bus";

const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Wrapper that publishes --p / --r to everything inside it. */
export function ScrollScene({ children, className = "", style, as: Tag = "div" }: { children: React.ReactNode; className?: string; style?: React.CSSProperties; as?: React.ElementType }) {
  const ref = useRef<HTMLElement | null>(null);
  useIso(() => (ref.current ? registerScroll(ref.current) : undefined), []);
  return <Tag ref={ref} className={className} style={style}>{children}</Tag>;
}

/**
 * Mask reveal: the frame opens as it scrolls into view while the picture settles from a slight zoom.
 * shape "up" opens from the bottom edge, "arch" reveals an arch, "wipe" reveals from the left.
 * Place inside (or as) a ScrollScene.
 */
export function MaskReveal({ children, shape = "up", className = "", own = false }: { children: React.ReactNode; shape?: "up" | "arch" | "wipe"; className?: string; own?: boolean }) {
  const inner = (
    <div className={`mask-${shape} h-full w-full`}>
      <div className="mask-zoom h-full w-full">{children}</div>
    </div>
  );
  return own ? <ScrollScene className={className}>{inner}</ScrollScene> : <div className={className}>{inner}</div>;
}

/** Layer that drifts against the scroll. Negative depth moves faster than the page (foreground), positive slower (background). */
export function Depth({ depth = 40, children, className = "", style }: { depth?: number; children?: React.ReactNode; className?: string; style?: React.CSSProperties }) {
  return <div className={`depth ${className}`} style={{ ["--depth" as string]: depth, ...style }}>{children}</div>;
}

/** Words arrive one after another as the heading scrolls in. The full text is always in the DOM and readable. */
export function Unveil({ text, className = "", as: Tag = "span" }: { text: string; className?: string; as?: React.ElementType }) {
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <Tag className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {words.map((w, i) => (<span key={i}><span className="unveil-word" style={{ ["--i" as string]: i, ["--n" as string]: words.length }}>{w}</span>{i < words.length - 1 ? " " : ""}</span>))}
      </span>
    </Tag>
  );
}

/** Slim ribbon showing how far through the story the recipient is. Decorative, never intercepts input. */
export function StoryRibbon() {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const doc = el.ownerDocument;
    const win = doc.defaultView ?? window;
    let raf = 0;
    const update = () => {
      raf = 0;
      const max = doc.documentElement.scrollHeight - win.innerHeight;
      const p = max > win.innerHeight ? Math.min(1, Math.max(0, win.scrollY / max)) : 0;
      el.style.transform = `scaleX(${p.toFixed(4)})`;
      el.parentElement!.style.opacity = max > win.innerHeight * 1.5 ? "1" : "0";
    };
    const on = () => { if (!raf) raf = win.requestAnimationFrame(update); };
    update();
    win.addEventListener("scroll", on, { passive: true });
    win.addEventListener("resize", on, { passive: true });
    const ro = new win.ResizeObserver(on);
    ro.observe(doc.body);
    return () => { win.removeEventListener("scroll", on); win.removeEventListener("resize", on); ro.disconnect(); if (raf) win.cancelAnimationFrame(raf); };
  }, []);
  return (
    <div aria-hidden data-ribbon className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[3px] opacity-0 transition-opacity duration-500">
      <div ref={bar} className="h-full origin-left bg-gradient-to-r from-[#e2bc76] via-[var(--accent,#6b3657)] to-[#ffb8a0]" style={{ transform: "scaleX(0)" }} />
    </div>
  );
}
