"use client";

import { useEffect, useSyncExternalStore } from "react";
import { disableSound, disposeAudio, enableSound, soundMuted, soundStatus, subscribeSound } from "@/lib/sound";

/** Snapshot string so useSyncExternalStore stays referentially stable. */
const snap = () => `${soundStatus()}|${soundMuted() ? 1 : 0}`;

export function useAudioState() {
  const s = useSyncExternalStore(subscribeSound, snap, () => "off|0");
  const [status, muted] = s.split("|");
  return { status: status as ReturnType<typeof soundStatus>, muted: muted === "1" };
}

/** The label always reflects what is really happening: never "on" until the audio context is running. */
export function soundLabel(a: ReturnType<typeof useAudioState>) {
  if (a.status === "on") return "Effects on";
  if (a.status === "blocked") return "Sound blocked, try again";
  if (a.status === "unsupported") return "Sound unavailable";
  return a.muted ? "Effects off" : "Enable sound effects";
}

/**
 * Sound-effects on/off only (V6.0.1: no music, no volume control). Nothing plays until a visitor presses the button.
 * `tone="dark"` is for dark surfaces (ivory controls). Leaving the page suspends audio.
 */
export function AudioControls({ className = "", tone = "light" }: { className?: string; tone?: "light" | "dark" }) {
  const a = useAudioState();
  useEffect(() => () => disposeAudio(), []);
  const on = a.status === "on";
  const dark = tone === "dark";
  const btn = `inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors disabled:opacity-50 ${dark ? "border-ivory/60 bg-ivory/10 text-ivory hover:bg-ivory/20" : "border-plum/40 bg-white text-plum hover:bg-plum/5"}`;
  return (
    <div role="group" aria-label="Sound effects" data-testid="audio-controls" className={`flex flex-wrap items-center gap-2 ${className}`}>
      <button type="button" data-testid="sound-toggle" className={btn} aria-pressed={on} onClick={() => (on ? disableSound() : void enableSound())}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 9v6h4l5 4V5L8 9H4z" />{on ? <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" /> : <path d="M17 9l5 6M22 9l-5 6" />}</svg>
        {soundLabel(a)}
      </button>
      {(a.status === "blocked" || a.status === "unsupported") && <p role="alert" className={`basis-full text-xs ${dark ? "text-ivory" : "text-[#9b2c3f]"}`}>{a.status === "blocked" ? "Your browser did not allow audio. Press the button again to retry." : "This browser cannot play web audio."}</p>}
    </div>
  );
}
