"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Docked action area for previews and recipient views.
 *  - A real bar (solid, bordered), not a floating pill, so it reads as its own area.
 *  - `ActionBarSpacer` reserves its height at the end of the document, so the final section
 *    (letter, signature, replay) always scrolls fully above it. Safe-area aware.
 *  - While the page is scrolling it recedes (smaller, translucent) and returns when scrolling stops,
 *    without changing layout.
 * Creator-only actions (Make This Mine, Back to editing) are passed as children; the recipient view passes none.
 */
const BAR_H = "calc(4.5rem + env(safe-area-inset-bottom))";

export function ActionBarSpacer() {
  return <div aria-hidden data-testid="action-bar-spacer" style={{ height: BAR_H }} />;
}

export function ActionBar({ children, label = "Gift actions" }: { children?: React.ReactNode; label?: string }) {
  const [quiet, setQuiet] = useState(false);
  const timer = useRef(0);
  useEffect(() => {
    const on = () => { setQuiet(true); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setQuiet(false), 700); };
    window.addEventListener("scroll", on, { passive: true });
    return () => { window.removeEventListener("scroll", on); window.clearTimeout(timer.current); };
  }, []);
  return (
    <div role="region" aria-label={label} data-testid="preview-action-bar" data-quiet={quiet ? "1" : "0"}
      className="fixed inset-x-0 bottom-0 z-[80] border-t border-plum/15 bg-[#fff8f0]/95 text-plum shadow-[0_-10px_30px_-18px_rgba(36,29,53,0.5)] backdrop-blur-md transition-[opacity,transform] duration-300 data-[quiet='1']:opacity-80"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className="mx-auto flex min-h-[4.5rem] max-w-2xl items-center justify-between gap-3 px-4 py-2">
        <div />
        <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">{children}</div>
      </div>
    </div>
  );
}
