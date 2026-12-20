"use client";

import { useEffect, useSyncExternalStore } from "react";
import { disableSound, disposeAudio, enableSound, musicPlaying, playMusic, setVolume, soundMuted, soundStatus, stopMusic, subscribeSound, volume } from "@/lib/sound";

/** Snapshot string so useSyncExternalStore stays referentially stable. */
const snap = () => `${soundStatus()}|${soundMuted() ? 1 : 0}|${musicPlaying() ? 1 : 0}|${volume()}`;

export function useAudioState() {
  const s = useSyncExternalStore(subscribeSound, snap, () => "off|0|0|0.8");
  const [status, muted, music, vol] = s.split("|");
  return { status: status as ReturnType<typeof soundStatus>, muted: muted === "1", music: music === "1", vol: Number(vol) };
}

/** The label always reflects what is really happening: never "on" until the audio context is running. */
export function soundLabel(a: ReturnType<typeof useAudioState>) {
  if (a.status === "on") return "Sound on";
  if (a.status === "blocked") return "Sound blocked, try again";
  if (a.status === "unsupported") return "Sound unavailable";
  return a.muted ? "Muted" : "Enable sound";
}

/**
 * Sound on/off, ambient music play/pause and volume. Nothing plays until a visitor presses a button.
 * `tone="dark"` is for dark surfaces (ivory controls). Leaving the page stops music and suspends audio.
 */
export function AudioControls({ scene = "warm", className = "", tone = "light" }: { scene?: string; className?: string; tone?: "light" | "dark" }) {
  const a = useAudioState();
  useEffect(() => () => disposeAudio(), []);
  const on = a.status === "on";
  const dark = tone === "dark";
  const btn = `inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors disabled:opacity-50 ${dark ? "border-ivory/60 bg-ivory/10 text-ivory hover:bg-ivory/20" : "border-plum/40 bg-white text-plum hover:bg-plum/5"}`;
  return (
    <div role="group" aria-label="Sound" data-testid="audio-controls" className={`flex flex-wrap items-center gap-2 ${className}`}>
      <button type="button" data-testid="sound-toggle" className={btn} aria-pressed={on} onClick={() => (on ? disableSound() : void enableSound())}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 9v6h4l5 4V5L8 9H4z" />{on ? <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" /> : <path d="M17 9l5 6M22 9l-5 6" />}</svg>
        {soundLabel(a)}
      </button>
      <button type="button" data-testid="music-toggle" className={btn} aria-pressed={a.music} disabled={!on} onClick={() => (a.music ? stopMusic() : playMusic(scene))}>{a.music ? "Pause music" : "Play music"}</button>
      <label className={`inline-flex min-h-11 items-center gap-2 text-sm ${dark ? "text-ivory" : "text-plum"}`}>Volume
        <input data-testid="volume" type="range" min={0} max={1} step={0.05} value={a.vol} onChange={(e) => setVolume(Number(e.target.value))} aria-label="Volume" className="w-24 accent-[var(--color-gold)]" />
      </label>
      {(a.status === "blocked" || a.status === "unsupported") && <p role="alert" className={`basis-full text-xs ${dark ? "text-ivory" : "text-[#9b2c3f]"}`}>{a.status === "blocked" ? "Your browser did not allow audio. Press the button again to retry." : "This browser cannot play web audio."}</p>}
    </div>
  );
}
