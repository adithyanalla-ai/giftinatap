"use client";

import { useEffect, useRef, useState } from "react";
import { AudioControls, soundLabel, useAudioState } from "@/components/ui/AudioControls";
import { disableSound, disposeAudio, enableSound } from "@/lib/sound";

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

export function ActionBar({ scene = "warm", children, label = "Gift actions" }: { scene?: string; children?: React.ReactNode; label?: string }) {
  const a = useAudioState();
  const [more, setMore] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => disposeAudio(), []); // leaving the page (any route change) stops music and suspends audio
  useEffect(() => {
    const on = () => { setQuiet(true); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setQuiet(false), 700); };
    window.addEventListener("scroll", on, { passive: true });
    return () => { window.removeEventListener("scroll", on); window.clearTimeout(timer.current); };
  }, []);
  const on = a.status === "on";
  return (
    <div role="region" aria-label={label} data-testid="preview-action-bar" data-quiet={quiet ? "1" : "0"}
      className="fixed inset-x-0 bottom-0 z-[80] border-t border-plum/15 bg-[#fff8f0]/95 text-plum shadow-[0_-10px_30px_-18px_rgba(36,29,53,0.5)] backdrop-blur-md transition-[opacity,transform] duration-300 data-[quiet='1']:opacity-80"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      {more && (
        <div className="mx-auto max-w-2xl px-4 pt-3">
          <AudioControls scene={scene} />
        </div>
      )}
      <div className="mx-auto flex min-h-[4.5rem] max-w-2xl items-center justify-between gap-3 px-4 py-2">
        <div className="flex items-center gap-2">
          <button type="button" data-testid="bar-sound" aria-pressed={on} onClick={() => (on ? disableSound() : void enableSound())}
            className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full border border-plum/40 bg-white px-3.5 text-sm font-medium text-plum hover:bg-plum/5">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 9v6h4l5 4V5L8 9H4z" />{on ? <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" /> : <path d="M17 9l5 6M22 9l-5 6" />}</svg>
            <span className="max-[380px]:sr-only">{soundLabel(a)}</span>
          </button>
          <button type="button" aria-expanded={more} aria-label="Music and volume" onClick={() => setMore((m) => !m)} className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-plum/40 bg-white text-plum hover:bg-plum/5">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></svg>
          </button>
        </div>
        <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">{children}</div>
      </div>
    </div>
  );
}
