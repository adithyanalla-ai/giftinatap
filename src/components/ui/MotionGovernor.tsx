"use client";
import { useEffect } from "react";

/**
 * Keeps looping ambient animations (floating, twinkling, drifting) from running when nobody can see them: they pause while their element is
 * off screen or the tab is hidden, and resume on return. Only INFINITE CSS animations are touched; one-shot entrances, the page-turn
 * leaf and anything finite are never paused, so nothing can get stuck half-way. Purely decorative: it changes no layout and no content.
 */
export function MotionGovernor() {
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined" || typeof document.getAnimations !== "function") return;
    const visible = new WeakMap<Element, boolean>();
    const tracked = new Set<Element>();
    const apply = (el: Element) => {
      const run = visible.get(el) !== false && !document.hidden;
      for (const a of el.getAnimations()) {
        if (a.effect?.getComputedTiming().iterations !== Infinity) continue;
        if (run && a.playState === "paused") a.play(); else if (!run && a.playState === "running") a.pause();
      }
    };
    const io = new IntersectionObserver((es) => { for (const e of es) { visible.set(e.target, e.isIntersecting); apply(e.target); } }, { rootMargin: "120px" });
    const scan = () => {
      for (const a of document.getAnimations()) {
        const el = (a.effect as KeyframeEffect | null)?.target;
        if (!el || tracked.has(el) || a.effect?.getComputedTiming().iterations !== Infinity) continue;
        if (el.closest("[data-page-leaf]")) continue;
        tracked.add(el); io.observe(el);
      }
    };
    const onVis = () => tracked.forEach(apply);
    document.addEventListener("visibilitychange", onVis);
    const t = window.setInterval(scan, 1500); scan();
    return () => { window.clearInterval(t); document.removeEventListener("visibilitychange", onVis); io.disconnect(); tracked.forEach((el) => { for (const a of el.getAnimations()) if (a.playState === "paused" && a.effect?.getComputedTiming().iterations === Infinity) a.play(); }); };
  }, []);
  return null;
}
