"use client";

/**
 * Optional sound. Muted by default; nothing plays until the visitor presses a sound button.
 * Everything is synthesised with Web Audio (no audio files, no licensing, no network).
 *
 * Graph:   effects  -> sfxBus  \
 *          music    -> musicBus -> master (volume / mute) -> compressor -> analyser -> destination
 *
 * Root cause of the old "Sound does nothing" report: effects peaked at 0.04-0.08 (about -25 dBFS) and
 * then went through a 0.7 master, chime() and whoosh() bypassed the volume control entirely, and the
 * UI said "Sound on" before the AudioContext had actually reached the "running" state. Now:
 *  - levels are set so a single effect is clearly audible at default volume,
 *  - every sound goes through one master so Mute and Volume affect everything,
 *  - enableSound() resolves only after the context is running, and reports "blocked" otherwise.
 * Only the volume is remembered (sessionStorage); "on" is never inherited from another page or preview.
 */
const VOL_KEY = "giat:volume";

export type SoundStatus = "off" | "on" | "blocked" | "unsupported";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let sfxBus: GainNode | null = null;
let musicBus: GainNode | null = null;
let analyser: AnalyserNode | null = null;
let status: SoundStatus = "off";
let everOn = false;
let music: { nodes: AudioNode[]; stops: (() => void)[]; gain: GainNode; scene: string; timer: number } | null = null;
let playing = false;
/** True while a customer's own video/audio is playing. Ambience is ducked to silence and effects are held so nothing overlaps personal media. */
let personalActive = false;
const listeners = new Set<() => void>();
const lastPlayed = new Map<string, number>();
const emit = () => listeners.forEach((l) => l());

/** Read-only diagnostics for tests and support. Contains event names only, never user content. */
interface Diag { events: string[]; blocked: number; contexts: number; state: () => string; level: () => number }
const diag: Diag = { events: [], blocked: 0, contexts: 0, state: () => ctx?.state ?? "none", level: () => measure() };
function note(e: string) { diag.events.push(e); if (diag.events.length > 80) diag.events.shift(); }
if (typeof window !== "undefined") (window as unknown as { __giatAudio?: Diag }).__giatAudio = diag;

function measure(): number {
  if (!analyser) return 0;
  const buf = new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(buf);
  let s = 0;
  for (const v of buf) s += v * v;
  return Math.sqrt(s / buf.length);
}

/** "On" is held in memory only, per page, and is set only once this page's AudioContext is verified running. */
function prefOn(): boolean { return status === "on"; }
export function soundOn(): boolean { return status === "on"; }
export function soundStatus(): SoundStatus { return status; }
/** True after sound was switched on and then muted, so the control can say "Muted" rather than "Enable sound". */
export function soundMuted(): boolean { return status === "off" && everOn; }
export function subscribeSound(cb: () => void) { listeners.add(cb); return () => { listeners.delete(cb); }; }

export function volume(): number {
  try { const v = parseFloat(sessionStorage.getItem(VOL_KEY) ?? "0.8"); return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.8; } catch { return 0.8; }
}
function applyMaster() {
  if (master && ctx) master.gain.setTargetAtTime(prefOn() ? volume() : 0, ctx.currentTime, 0.03);
}
export function setVolume(v: number) {
  const c = Math.min(1, Math.max(0, v));
  try { sessionStorage.setItem(VOL_KEY, String(c)); } catch { /* ignore */ }
  applyMaster();
  emit();
}

function ensureContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (ctx && ctx.state !== "closed") return ctx;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) { status = "unsupported"; return null; }
  ctx = new AC();
  diag.contexts++;
  master = ctx.createGain();
  master.gain.value = prefOn() ? volume() : 0;
  const comp = ctx.createDynamicsCompressor(); // keeps layered effects from clipping
  analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
  sfxBus = ctx.createGain(); sfxBus.gain.value = 1;
  musicBus = ctx.createGain(); musicBus.gain.value = 0.5; // ambience sits under the effects
  sfxBus.connect(master); musicBus.connect(master);
  master.connect(comp); comp.connect(analyser); analyser.connect(ctx.destination);
  return ctx;
}

/** A hidden tab must not keep playing: the context is suspended while hidden and resumed on return, only if sound was on. */
let visibilityHooked = false;
function hookVisibility() {
  if (visibilityHooked || typeof document === "undefined") return;
  visibilityHooked = true;
  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    if (document.hidden) { if (ctx.state === "running") void ctx.suspend(); }
    else if (status === "on" && ctx.state === "suspended") void ctx.resume();
  });
}

/** Resume with a timeout so a blocked context never leaves the UI waiting forever. */
async function running(c: AudioContext): Promise<boolean> {
  if (c.state === "running") return true;
  try { await Promise.race([c.resume(), new Promise((r) => setTimeout(r, 1200))]); } catch { /* blocked */ }
  return (c.state as AudioContextState) === "running";
}

/**
 * Turns sound on. Call from a click. Resolves "on" only when audio is genuinely running and a short
 * confirmation chime has been scheduled; otherwise "blocked" (browser refused) or "unsupported".
 */
export async function enableSound(): Promise<SoundStatus> {
  hookVisibility();
  const c = ensureContext();
  if (!c) { status = "unsupported"; note("unsupported"); emit(); return status; }
  if (!(await running(c))) { status = "blocked"; diag.blocked++; note("blocked"); emit(); return status; }
  status = "on"; everOn = true; applyMaster(); note("enabled"); emit();
  play("confirm", () => { [660, 880, 1320].forEach((f, i) => tone(c, f, i * 0.11, 0.9, 0.3)); });
  return status;
}
export function disableSound() {
  status = "off";
  stopMusic(0.15);
  applyMaster(); note("muted"); emit();
}
/** Toggle helper for simple buttons. */
export function setSound(on: boolean) { if (on) void enableSound(); else disableSound(); }

/** Runs `fn` only when sound is on and the context is running. De-duplicates rapid repeats of the same effect. */
function play(name: string, fn: (c: AudioContext) => void, minGap = 90): boolean {
  if (!soundOn() || personalActive) return false;
  const c = ensureContext(); if (!c) return false;
  const now = performance.now();
  if (now - (lastPlayed.get(name) ?? -1e9) < minGap) return false;
  lastPlayed.set(name, now);
  if (c.state !== "running") void c.resume();
  note(name); fn(c); return true;
}

function noise(c: AudioContext, dur: number) {
  const buf = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * dur)), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(); s.buffer = buf; return s;
}
function burst(c: AudioContext, o: { dur: number; type: BiquadFilterType; f0: number; f1: number; peak: number; at?: number; q?: number }) {
  const s = noise(c, o.dur), f = c.createBiquadFilter(), g = c.createGain();
  const t = c.currentTime + (o.at ?? 0);
  f.type = o.type; f.Q.value = o.q ?? 1; f.frequency.setValueAtTime(o.f0, t); f.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.peak, t + o.dur * 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  s.connect(f).connect(g).connect(sfxBus!); s.start(t); s.stop(t + o.dur + 0.05);
}
function tone(c: AudioContext, f: number, at: number, dur: number, peak: number, type: OscillatorType = "sine", slideTo?: number, bus: GainNode | null = sfxBus) {
  const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus!); o.start(t); o.stop(t + dur + 0.05);
}
const bell = (c: AudioContext, f: number, at: number, peak = 0.28) => { tone(c, f, at, 1.4, peak); tone(c, f * 2.01, at, 0.7, peak * 0.3); };

/** Soft bell tones (Hz). */
export function chime(freqs: number[] = [784]) {
  play("chime:" + freqs.join(","), (c) => freqs.forEach((f, i) => bell(c, f, i * 0.14)));
}
/** Filtered-noise sweep for doors and paper. */
export function whoosh(kind: "door" | "paper" = "door") {
  play("whoosh:" + kind, (c) => {
    if (kind === "door") { burst(c, { dur: 1.6, type: "lowpass", f0: 160, f1: 900, peak: 0.55 }); tone(c, 98, 0, 1.4, 0.18, "triangle", 70); }
    else burst(c, { dur: 0.5, type: "bandpass", f0: 2400, f1: 5200, peak: 0.28 });
  });
}

export type Sfx =
  | "giftOpen" | "paper" | "envelope" | "door" | "chime" | "balloonPop" | "pageTurn" | "confetti" | "squeak" | "heart"
  | "candle" | "blow" | "lantern" | "bouquet" | "hug" | "highFive" | "crunch" | "shutter" | "swap" | "photo" | "countdown" | "seal" | "yes" | "key" | "chest" | "curtain" | "ignite";

/** Plays a short synthesised effect. Silent unless sound is on; safe to call from any handler. */
export function sfx(name: Sfx) {
  play("sfx:" + name, (c) => {
    switch (name) {
      case "giftOpen": burst(c, { dur: 0.35, type: "bandpass", f0: 900, f1: 3200, peak: 0.4 }); [523, 659, 784, 1046].forEach((f, i) => bell(c, f, 0.12 + i * 0.09, 0.24)); break;
      case "paper": burst(c, { dur: 0.45, type: "bandpass", f0: 2400, f1: 5200, peak: 0.3 }); break;
      case "envelope": burst(c, { dur: 0.3, type: "highpass", f0: 1500, f1: 4000, peak: 0.28 }); bell(c, 880, 0.25, 0.2); break;
      case "seal": tone(c, 180, 0, 0.18, 0.4, "triangle", 90); burst(c, { dur: 0.08, type: "highpass", f0: 2000, f1: 5000, peak: 0.25 }); break;
      case "door": whoosh("door"); break;
      case "chime": [784, 988].forEach((f, i) => bell(c, f, i * 0.14)); break;
      case "balloonPop": burst(c, { dur: 0.14, type: "highpass", f0: 800, f1: 6000, peak: 0.7 }); tone(c, 240, 0, 0.14, 0.3, "triangle", 70); break;
      case "pageTurn": burst(c, { dur: 0.4, type: "bandpass", f0: 1200, f1: 3800, peak: 0.3 }); break;
      case "confetti": for (let i = 0; i < 7; i++) burst(c, { dur: 0.12, type: "highpass", f0: 3000, f1: 7000, peak: 0.22, at: i * 0.05 }); [523, 659, 784].forEach((f, i) => bell(c, f, 0.05 + i * 0.1, 0.2)); break;
      case "squeak": tone(c, 520, 0, 0.14, 0.25, "triangle", 900); break;
      case "heart": tone(c, 392, 0, 0.6, 0.24); tone(c, 587, 0.12, 0.8, 0.2); break;
      case "candle": burst(c, { dur: 0.25, type: "bandpass", f0: 600, f1: 1800, peak: 0.25 }); bell(c, 1175, 0.1, 0.18); break;
      case "blow": burst(c, { dur: 0.7, type: "bandpass", f0: 500, f1: 250, peak: 0.45, q: 0.6 }); break;
      case "lantern": burst(c, { dur: 0.3, type: "bandpass", f0: 800, f1: 2000, peak: 0.2 }); [392, 523, 659].forEach((f, i) => bell(c, f, 0.1 + i * 0.12, 0.18)); break;
      case "bouquet": [523, 659, 784, 988, 1175].forEach((f, i) => bell(c, f, i * 0.07, 0.16)); break;
      case "hug": tone(c, 262, 0, 0.9, 0.26); tone(c, 330, 0.05, 0.9, 0.22); tone(c, 392, 0.1, 1.0, 0.2); break;
      case "highFive": burst(c, { dur: 0.09, type: "bandpass", f0: 1800, f1: 3200, peak: 0.7, q: 2 }); tone(c, 330, 0, 0.12, 0.3, "triangle", 220); break;
      case "crunch": for (let i = 0; i < 3; i++) burst(c, { dur: 0.07, type: "bandpass", f0: 3500, f1: 1800, peak: 0.45, at: i * 0.09, q: 3 }); break;
      case "shutter": burst(c, { dur: 0.05, type: "highpass", f0: 3500, f1: 7000, peak: 0.6 }); burst(c, { dur: 0.06, type: "highpass", f0: 2500, f1: 6000, peak: 0.5, at: 0.09 }); tone(c, 1400, 0, 0.05, 0.12, "square"); break;
      case "swap": tone(c, 523, 0, 0.15, 0.24, "triangle"); tone(c, 784, 0.12, 0.2, 0.24, "triangle"); bell(c, 1047, 0.26, 0.2); break;
      case "photo": burst(c, { dur: 0.35, type: "bandpass", f0: 700, f1: 2400, peak: 0.25 }); bell(c, 880, 0.2, 0.18); break;
      case "countdown": tone(c, 740, 0, 0.12, 0.25, "triangle"); break;
      case "key": [1568, 2093].forEach((f, i) => bell(c, f, i * 0.09, 0.16)); burst(c, { dur: 0.05, type: "highpass", f0: 3000, f1: 6000, peak: 0.3, at: 0.2 }); break;
      case "chest": tone(c, 120, 0, 0.7, 0.3, "triangle", 260); burst(c, { dur: 0.5, type: "bandpass", f0: 400, f1: 1200, peak: 0.25 }); [523, 784, 1046].forEach((f, i) => bell(c, f, 0.5 + i * 0.08, 0.2)); break;
      case "curtain": burst(c, { dur: 1.1, type: "bandpass", f0: 250, f1: 1100, peak: 0.32, q: 0.5 }); break;
      case "ignite": burst(c, { dur: 0.18, type: "highpass", f0: 1800, f1: 5000, peak: 0.3 }); bell(c, 660, 0.12, 0.16); break;
      case "yes": [523, 659, 784, 1047].forEach((f, i) => bell(c, f, i * 0.09, 0.22)); break;
    }
  });
}

/** Distinct, original ambience per experience family. Each is a quiet pad plus a sparse pentatonic bell line. */
const SCENES: Record<string, { pad: number[]; line: number[]; every: number }> = {
  warm: { pad: [261.6, 329.6, 392], line: [523, 587, 659, 784, 880], every: 2400 },
  tender: { pad: [220, 277.2, 329.6], line: [440, 494, 554, 659, 740], every: 3000 },
  starry: { pad: [196, 246.9, 293.7], line: [392, 440, 494, 587, 659], every: 3200 },
  bright: { pad: [293.7, 370, 440], line: [587, 659, 740, 880, 988], every: 1800 },
  birthday: { pad: [261.6, 329.6, 392], line: [523, 659, 784, 1047], every: 1500 },
  wedding: { pad: [174.6, 220, 261.6], line: [349, 440, 523, 587, 698], every: 2800 },
  romantic: { pad: [196, 246.9, 311], line: [392, 466, 523, 622, 784], every: 2800 },
  friendship: { pad: [293.7, 370, 440], line: [587, 659, 784, 880, 988], every: 1700 },
  memory: { pad: [220, 261.6, 329.6], line: [440, 523, 587, 659, 784], every: 3400 },
};
export function musicPlaying() { return playing; }
export function personalMediaActive() { return personalActive; }
/** Called by the media player: while personal media plays, the ambient bed fades to silence and effects are held; both resume when it stops. */
export function setPersonalMediaActive(active: boolean) {
  if (personalActive === active) return;
  personalActive = active;
  if (musicBus && ctx) musicBus.gain.setTargetAtTime(active ? 0.0001 : 0.5, ctx.currentTime, 0.2);
  note(active ? "personal-media:start" : "personal-media:stop"); emit();
}
export function musicScene() { return music?.scene ?? null; }

/** Starts the quiet generated ambience. Only call from a user gesture. Fades in; replaces any current scene. */
export function playMusic(scene = "warm") {
  if (!soundOn()) return;
  const c = ensureContext(); if (!c) return;
  if (c.state !== "running") void c.resume();
  stopMusic(0.4);
  const sc = SCENES[scene] ?? SCENES.warm!;
  const gain = c.createGain(); gain.gain.setValueAtTime(0.0001, c.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.16, c.currentTime + 2.2);
  gain.connect(musicBus!);
  const nodes: AudioNode[] = [gain]; const stops: (() => void)[] = [];
  sc.pad.forEach((f, i) => {
    const o = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain();
    o.type = "sine"; o.frequency.value = f; lfo.frequency.value = 0.12 + i * 0.05; lg.gain.value = 1.5;
    lfo.connect(lg).connect(o.frequency); o.connect(gain); o.start(); lfo.start();
    nodes.push(o, lfo, lg); stops.push(() => { try { o.stop(); lfo.stop(); } catch { /* already stopped */ } });
  });
  let n = 0;
  const timer = window.setInterval(() => {
    if (!playing || !ctx || ctx.state !== "running") return;
    const f = sc.line[(n++ * 3 + (n % 2)) % sc.line.length]!;
    tone(ctx, f, 0, 2.2, 0.1, "sine", undefined, musicBus);
  }, sc.every);
  music = { nodes, stops, gain, scene, timer }; playing = true; note("music:" + scene); emit();
}
/** Fades the music out and releases its nodes. */
export function stopMusic(fade = 0.8) {
  const m = music; if (!m || !ctx) { playing = false; return; }
  music = null; playing = false;
  window.clearInterval(m.timer);
  m.gain.gain.cancelScheduledValues(ctx.currentTime);
  m.gain.gain.setValueAtTime(Math.max(m.gain.gain.value, 0.0001), ctx.currentTime);
  m.gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + fade);
  setTimeout(() => { m.stops.forEach((f) => f()); m.nodes.forEach((n) => { try { n.disconnect(); } catch { /* ignore */ } }); }, fade * 1000 + 80);
  note("music:stop"); emit();
}
/** Call when leaving a page/scene: stops music and suspends the context so nothing lingers. */
export function disposeAudio() {
  stopMusic(0.3);
  if (ctx) setTimeout(() => { if (!playing && ctx && ctx.state === "running") void ctx.suspend(); }, 500);
  note("dispose");
}
/** Maps an experience to its ambience family. */
export const sceneFor = (templateId: string): string =>
  ({ "birthday-wonderland": "birthday", "little-birthday-surprise": "birthday", "secret-celebration": "bright",
     "royal-vows": "wedding", "sacred-beginnings": "wedding", "under-the-stars": "romantic", "will-you-be-mine": "romantic",
     "my-favourite-human": "romantic", "partners-in-crime": "friendship", "little-memories": "memory",
     "sorry-my-favourite-person": "tender", "reasons-youre-special": "tender" } as Record<string, string>)[templateId] ?? "warm";
