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

/** Soft filtered-noise sweep, used for doors and paper. Synthesised; no audio files. */
export function whoosh(kind: "door" | "paper" = "door") {
  if (!soundOn() || typeof window === "undefined") return;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  ctx ??= new AC();
  void ctx.resume();
  const dur = kind === "door" ? 1.6 : 0.5;
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = kind === "door" ? "lowpass" : "bandpass";
  const t0 = ctx.currentTime;
  f.frequency.setValueAtTime(kind === "door" ? 180 : 2400, t0);
  f.frequency.exponentialRampToValueAtTime(kind === "door" ? 700 : 5200, t0 + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(kind === "door" ? 0.16 : 0.06, t0 + dur * 0.35);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t0);
}
