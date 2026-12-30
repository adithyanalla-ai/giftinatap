"use client";

import { disableSound, enableSound } from "@/lib/sound";
import { soundLabel, useAudioState } from "./AudioControls";

/** Compact header control. Its name and pressed state always match the real audio state. */
export function SoundToggle({ className = "" }: { className?: string }) {
  const a = useAudioState();
  const on = a.status === "on";
  return (
    <button
      type="button"
      data-testid="nav-sound"
      onClick={() => (on ? disableSound() : void enableSound())}
      aria-pressed={on}
      aria-label={on ? "Sound effects on. Turn off" : a.status === "blocked" ? "Sound effects were blocked by the browser. Try again" : a.muted ? "Sound effects off. Turn on" : "Enable sound effects"}
      title={soundLabel(a)}
      className={`flex h-11 w-11 items-center justify-center rounded-full border border-plum/30 text-plum transition-colors hover:bg-plum/5 ${on ? "bg-plum/10" : ""} ${className}`}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M4 9v6h4l5 4V5L8 9H4z" />
        {on ? <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" /> : <path d="M17 9l5 6M22 9l-5 6" />}
      </svg>
    </button>
  );
}
