"use client";

/**
 * One shared, passive scroll listener drives every scroll-linked effect.
 * Each registered element gets CSS variables:
 *   --p  view progress 0 → 1 (element enters at the bottom → leaves at the top)
 *   --r  reveal progress 0 → 1 (top edge travels from 95% to 42% of the viewport height)
 * Effects are pure CSS (transform / opacity / clip-path) reading those variables, so React never re-renders on scroll.
 * Scrolling is never intercepted. The scroller is the element's own window, so an iframe preview
 * (Quick Preview, studio) is measured against its own viewport, not the parent page.
 * Without JavaScript, or with reduced motion, the variables are absent and CSS falls back to the finished state.
 */
type Win = Window & typeof globalThis;
interface Entry { el: HTMLElement; visible: boolean }
interface Bus { entries: Set<Entry>; raf: number; io: IntersectionObserver; onScroll: () => void; win: Win }

const buses = new WeakMap<Window, Bus>();
const clamp = (n: number) => Math.min(1, Math.max(0, n));

function frame(bus: Bus) {
  bus.raf = 0;
  const vh = bus.win.innerHeight || 1;
  bus.entries.forEach((en) => {
    if (!en.visible) return;
    const r = en.el.getBoundingClientRect();
    const p = clamp((vh - r.top) / (vh + r.height));
    const rev = clamp((vh * 0.95 - r.top) / (vh * 0.53));
    en.el.style.setProperty("--p", p.toFixed(4));
    en.el.style.setProperty("--r", rev.toFixed(4));
  });
}

function busFor(win: Win): Bus {
  let bus = buses.get(win);
  if (bus) return bus;
  const entries = new Set<Entry>();
  const onScroll = () => { if (!b.raf) b.raf = win.requestAnimationFrame(() => frame(b)); };
  const io = new win.IntersectionObserver((list) => {
    list.forEach((l) => { entries.forEach((en) => { if (en.el === l.target) en.visible = l.isIntersecting; }); });
    onScroll();
  }, { rootMargin: "20% 0px 20% 0px" });
  const b: Bus = { entries, raf: 0, io, onScroll, win };
  win.addEventListener("scroll", onScroll, { passive: true });
  win.addEventListener("resize", onScroll, { passive: true });
  win.addEventListener("load", onScroll);
  buses.set(win, b);
  bus = b;
  return bus;
}

export function registerScroll(el: HTMLElement): () => void {
  const win = (el.ownerDocument.defaultView ?? window) as Win;
  if (win.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const bus = busFor(win);
  const en: Entry = { el, visible: true };
  bus.entries.add(en);
  bus.io.observe(el);
  frame(bus); // set the values before the first paint
  return () => {
    bus.entries.delete(en);
    bus.io.unobserve(el);
    el.style.removeProperty("--p");
    el.style.removeProperty("--r");
    if (bus.entries.size === 0) {
      win.removeEventListener("scroll", bus.onScroll);
      win.removeEventListener("resize", bus.onScroll);
      win.removeEventListener("load", bus.onScroll);
      bus.io.disconnect();
      if (bus.raf) win.cancelAnimationFrame(bus.raf);
      buses.delete(win);
    }
  };
}
