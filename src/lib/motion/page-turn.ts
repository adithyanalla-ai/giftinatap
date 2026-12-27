/**
 * Page-turn physics for the paper leaf (V5.9). Pure and deterministic, so it can be unit-tested and sampled frame by frame.
 *
 * The leaf is a row of N narrow strips hinged to each other like a bent sheet of paper. Strip 0 rotates about the spine by the ROOT angle
 * (0 → 180°); every later strip adds a small RELATIVE bend on top of its neighbour. Varying that bend over time is what gives the paper
 * curvature: the free edge LEADS at the start (the page lifts and curls towards the spine), is flat in the middle and TRAILS near the end
 * (the edge drags, then settles flat). All angles here are positive magnitudes in degrees; the renderer applies the direction.
 */
export const TURN_STRIPS = 12;
export const TURN_SAMPLES = 40;
/** Total extra bend of the free edge at the peak of the curl, in degrees (spread evenly over the strips). */
export const MAX_BEND = 38;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const bump = (t: number, a: number, b: number) => (t <= a || t >= b ? 0 : Math.sin((Math.PI * (t - a)) / (b - a)) ** 2);

/** Eased fraction of the half-turn (0 = resting, 1 = landed). Starts gently (anticipation), peaks mid-turn, settles gently. */
export function rootFraction(t: number): number {
  const x = clamp01(t);
  const sine = 0.5 * (1 - Math.cos(Math.PI * x));
  const cubic = x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
  return 0.55 * sine + 0.45 * cubic;
}

/** Per-strip relative bend in degrees (positive = curling towards the direction of travel). Zero at both ends: the page rests flat. */
export function bendPerStrip(t: number, strips = TURN_STRIPS): number {
  const lead = bump(t, 0, 0.58) * (0.75 + 0.25 * Math.sin(Math.PI * clamp01(t / 0.3)));
  const lag = bump(t, 0.5, 1) * 0.55;
  return (MAX_BEND / Math.max(1, strips - 1)) * (lead - lag);
}

export interface StripFrames {
  /** rotation relative to the previous strip (strip 0: relative to the spine), degrees, positive magnitude */
  rel: number[];
  /** absolute angle of the strip from the page plane, degrees */
  abs: number[];
  frontDark: number[]; frontSheen: number[]; backDark: number[]; backSheen: number[];
}
export interface TurnFrames {
  samples: number; strips: number;
  stripFrames: StripFrames[];
  /** shadow on the page being uncovered (at the leaf's starting side) and on the page about to be covered: width scale 0..1 and opacity */
  under: { scale: number[]; opacity: number[] };
  landing: { scale: number[]; opacity: number[] };
  /** where the free edge is, as a fraction of one page width measured from the spine (positive = still on the starting side) */
  tipX: number[];
}

const rad = (d: number) => (d * Math.PI) / 180;
/** Darkness of a face at angle `a` degrees from flat: none when flat (facing the light), deepest when edge-on. */
const dark = (a: number, extra = 0) => 0.27 * Math.sin(rad(Math.min(90, Math.max(0, a)))) ** 1.2 + extra;
const sheen = (a: number, centre: number) => 0.34 * Math.exp(-(((a - centre) / 15) ** 2));

export function buildTurn(strips = TURN_STRIPS, samples = TURN_SAMPLES): TurnFrames {
  const out: TurnFrames = { samples, strips, stripFrames: Array.from({ length: strips }, () => ({ rel: [], abs: [], frontDark: [], frontSheen: [], backDark: [], backSheen: [] })), under: { scale: [], opacity: [] }, landing: { scale: [], opacity: [] }, tipX: [] };
  for (let s = 0; s < samples; s++) {
    const t = s / (samples - 1);
    const root = 180 * rootFraction(t);
    const bend = bendPerStrip(t, strips);
    let abs = root, x = 0, mean = 0;
    for (let k = 0; k < strips; k++) {
      const rel = k === 0 ? root : bend;
      if (k > 0) abs += bend;
      const a = Math.min(180, Math.max(0, abs));
      const f = out.stripFrames[k]!;
      f.rel.push(rel); f.abs.push(a);
      // the front face is seen while the strip is within 90° of flat; the back face after that
      f.frontDark.push(a <= 90 ? clamp01(dark(a)) : 0);
      f.frontSheen.push(a <= 90 ? sheen(a, 34) : 0);
      const ab = 180 - a;
      f.backDark.push(a > 90 ? clamp01(dark(ab, 0.06 * Math.max(0, 1 - Math.pow(t, 6)))) : 0);
      f.backSheen.push(a > 90 ? sheen(ab, 34) : 0);
      x += Math.cos(rad(a)) / strips; mean += a / strips;
    }
    out.tipX.push(x);
    const lift = Math.sin(rad(Math.min(180, mean)));
    out.under.scale.push(clamp01(Math.max(0, x) + 0.04));
    out.under.opacity.push(clamp01(0.55 * lift * (x > -0.02 ? 1 : 0)));
    out.landing.scale.push(clamp01(Math.max(0, -x)));
    out.landing.opacity.push(clamp01(0.5 * lift * (x < 0.02 ? 1 : 0)));
  }
  return out;
}
