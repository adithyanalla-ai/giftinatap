"use client";

import { useEffect, useSyncExternalStore } from "react";
import { disposeAudio, musicPlaying, playMusic, setSound, setVolume, soundOn, stopMusic, subscribeSound, volume } from "@/lib/sound";

/** Sound on/off, ambient music play/pause and volume. Nothing plays until a visitor presses a button. */
export function AudioControls({ scene = "warm", className = "" }: { scene?: string; className?: string }) {
  const on = useSyncExternalStore(subscribeSound, soundOn, () => false);
  const music = useSyncExternalStore(subscribeSound, musicPlaying, () => false);
  const vol = useSyncExternalStore(subscribeSound, volume, () => 0.7);
  useEffect(() => () => disposeAudio(), []); // leaving the page stops music and suspends audio
  const btn = "inline-flex min-h-11 items-center rounded-full border border-plum/25 px-4 text-sm text-plum hover:bg-plum/5";
  return (
    <div role="group" aria-label="Sound" className={`flex flex-wrap items-center gap-2 ${className}`}>
      <button type="button" className={btn} aria-pressed={on} onClick={() => setSound(!on)}>{on ? "Sound on" : "Sound off"}</button>
      <button type="button" className={btn} aria-pressed={music} disabled={!on} onClick={() => (music ? stopMusic() : playMusic(scene))}>{music ? "Pause music" : "Play music"}</button>
      <label className="inline-flex min-h-11 items-center gap-2 text-sm text-plum">Volume
        <input type="range" min={0} max={1} step={0.05} value={vol} disabled={!on} onChange={(e) => setVolume(Number(e.target.value))} aria-label="Volume" className="w-24" />
      </label>
    </div>
  );
}
