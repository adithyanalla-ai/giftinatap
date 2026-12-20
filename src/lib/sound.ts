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
  if (!on) stopMusic(0.2);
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

/* ---------------------------------------------------------------------------------------------
 * Audio manager additions. All sound is synthesised (Web Audio); no files, no licensing, no network.
 * Rules: nothing plays unless the visitor switched sound on (a click), nothing autoplays, and the
 * ambient music is a gentle generated pad that is only ever started by an explicit play action.
 * ------------------------------------------------------------------------------------------- */
const VOL_KEY = "giat:volume";
let master: GainNode | null = null;
let music: { nodes: AudioNode[]; stops: (() => void)[]; gain: GainNode; scene: string } | null = null;
let playing = false;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx ??= new AC();
  if (!master) { master = ctx.createGain(); master.gain.value = volume(); master.connect(ctx.destination); }
  void ctx.resume();
  return ctx;
}
export function volume(): number {
  try { const v = parseFloat(sessionStorage.getItem(VOL_KEY) ?? "0.7"); return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.7; } catch { return 0.7; }
}
export function setVolume(v: number) {
  const c = Math.min(1, Math.max(0, v));
  try { sessionStorage.setItem(VOL_KEY, String(c)); } catch { /* ignore */ }
  if (master && ctx) master.gain.setTargetAtTime(c, ctx.currentTime, 0.05);
  listeners.forEach((l) => l());
}

function noise(c: AudioContext, dur: number) {
  const buf = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * dur)), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(); s.buffer = buf; return s;
}
function burst(c: AudioContext, o: { dur: number; type: BiquadFilterType; f0: number; f1: number; peak: number; at?: number }) {
  const s = noise(c, o.dur), f = c.createBiquadFilter(), g = c.createGain();
  const t = c.currentTime + (o.at ?? 0);
  f.type = o.type; f.frequency.setValueAtTime(o.f0, t); f.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.peak, t + o.dur * 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  s.connect(f).connect(g).connect(master!); s.start(t);
}
function tone(c: AudioContext, f: number, at: number, dur: number, peak: number, type: OscillatorType = "sine", slideTo?: number) {
  const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master!); o.start(t); o.stop(t + dur + 0.05);
}

export type Sfx = "giftOpen" | "paper" | "envelope" | "door" | "chime" | "balloonPop" | "pageTurn" | "confetti" | "squeak" | "heart";
/** Plays a short synthesised effect. Silent unless sound is on; safe to call from any handler. */
export function sfx(name: Sfx) {
  if (!soundOn()) return;
  const c = audio(); if (!c) return;
  switch (name) {
    case "giftOpen": burst(c, { dur: 0.35, type: "bandpass", f0: 900, f1: 3200, peak: 0.07 }); [523, 659, 784, 1046].forEach((f, i) => tone(c, f, 0.12 + i * 0.09, 1.1, 0.06)); break;
    case "paper": burst(c, { dur: 0.45, type: "bandpass", f0: 2400, f1: 5200, peak: 0.06 }); break;
    case "envelope": burst(c, { dur: 0.3, type: "highpass", f0: 1500, f1: 4000, peak: 0.05 }); tone(c, 880, 0.25, 0.7, 0.04); break;
    case "door": whoosh("door"); break;
    case "chime": chime([784, 988]); break;
    case "balloonPop": burst(c, { dur: 0.12, type: "highpass", f0: 800, f1: 6000, peak: 0.16 }); tone(c, 220, 0, 0.12, 0.05, "triangle", 70); break;
    case "pageTurn": burst(c, { dur: 0.4, type: "bandpass", f0: 1200, f1: 3800, peak: 0.05 }); break;
    case "confetti": for (let i = 0; i < 6; i++) burst(c, { dur: 0.1, type: "highpass", f0: 3000, f1: 7000, peak: 0.04, at: i * 0.05 }); break;
    case "squeak": tone(c, 520, 0, 0.14, 0.05, "triangle", 900); break;
    case "heart": tone(c, 392, 0, 0.5, 0.05); tone(c, 587, 0.12, 0.7, 0.04); break;
  }
}

export function musicPlaying() { return playing; }
export function musicScene() { return music?.scene ?? null; }
const SCENES: Record<string, number[]> = { warm: [261.6, 329.6, 392], tender: [220, 277.2, 329.6], starry: [196, 246.9, 293.7], bright: [293.7, 370, 440] };

/** Starts a quiet generated ambient pad. Only call from a user gesture. Fades in; replaces any current scene. */
export function playMusic(scene: keyof typeof SCENES | string = "warm") {
  if (!soundOn()) return;
  const c = audio(); if (!c) return;
  stopMusic(0.4);
  const gain = c.createGain(); gain.gain.setValueAtTime(0.0001, c.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.05, c.currentTime + 2);
  gain.connect(master!);
  const nodes: AudioNode[] = [gain]; const stops: (() => void)[] = [];
  (SCENES[scene] ?? SCENES.warm!).forEach((f, i) => {
    const o = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain();
    o.type = "sine"; o.frequency.value = f; lfo.frequency.value = 0.12 + i * 0.05; lg.gain.value = 1.5;
    lfo.connect(lg).connect(o.frequency); o.connect(gain); o.start(); lfo.start();
    nodes.push(o, lfo, lg); stops.push(() => { try { o.stop(); lfo.stop(); } catch { /* already stopped */ } });
  });
  music = { nodes, stops, gain, scene }; playing = true; listeners.forEach((l) => l());
}
/** Fades the music out and releases its nodes. */
export function stopMusic(fade = 0.8) {
  const m = music; if (!m || !ctx) { playing = false; return; }
  music = null; playing = false;
  m.gain.gain.cancelScheduledValues(ctx.currentTime);
  m.gain.gain.setValueAtTime(Math.max(m.gain.gain.value, 0.0001), ctx.currentTime);
  m.gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + fade);
  setTimeout(() => { m.stops.forEach((f) => f()); m.nodes.forEach((n) => { try { n.disconnect(); } catch { /* ignore */ } }); }, fade * 1000 + 80);
  listeners.forEach((l) => l());
}
/** Call when leaving a page/scene: stops music and suspends the context so nothing lingers. */
export function disposeAudio() {
  stopMusic(0.3);
  if (ctx) setTimeout(() => { if (!playing) void ctx?.suspend(); }, 500);
}
