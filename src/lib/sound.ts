"use client";

/**
 * Optional sound. Muted by default; nothing plays until the visitor turns it on.
 * Tones are synthesised with the Web Audio API, so there are no audio files and no
 * licensing concerns. The preference lives in sessionStorage only.
 */
const KEY = "giat:sound";
let ctx: AudioContext | null = null;
const listeners = new Set<() => void>();

export function soundOn(): boolean {
  try { return sessionStorage.getItem(KEY) === "on"; } catch { return false; }
}
export function setSound(on: boolean) {
  try { sessionStorage.setItem(KEY, on ? "on" : "off"); } catch { /* ignore */ }
  listeners.forEach((l) => l());
  if (on) chime([660, 880]); // confirms sound is on
}
export function subscribeSound(cb: () => void) {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

/** Plays soft bell tones (Hz). No-op while muted or without Web Audio. */
export function chime(freqs: number[] = [784]) {
  if (!soundOn() || typeof window === "undefined") return;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  ctx ??= new AC();
  void ctx.resume();
  const t0 = ctx.currentTime;
  freqs.forEach((f, i) => {
    const o = ctx!.createOscillator();
    const g = ctx!.createGain();
    o.type = "sine";
    o.frequency.value = f;
    const t = t0 + i * 0.14;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.08, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    o.connect(g).connect(ctx!.destination);
    o.start(t);
    o.stop(t + 1.3);
  });
}
