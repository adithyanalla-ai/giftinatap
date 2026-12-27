import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTurn, rootFraction, TURN_STRIPS, TURN_SAMPLES } from "../../src/lib/motion/page-turn";

const f = buildTurn(TURN_STRIPS, TURN_SAMPLES);

test("root angle rises monotonically from rest (0°) to flat on the other side (180°)", () => {
  const root = f.stripFrames[0]!.abs;
  assert.equal(root[0], 0);
  assert.ok(Math.abs(root[root.length - 1]! - 180) < 1e-6);
  for (let i = 1; i < root.length; i++) assert.ok(root[i]! >= root[i - 1]! - 1e-9, `non-monotonic at ${i}`);
  assert.equal(rootFraction(0), 0);
  assert.ok(Math.abs(rootFraction(1) - 1) < 1e-9);
});

test("the page is perfectly flat at both ends: no residual bend, shading or shadow", () => {
  for (const idx of [0, f.samples - 1]) {
    for (let k = 1; k < TURN_STRIPS; k++) assert.ok(Math.abs(f.stripFrames[k]!.rel[idx]!) < 1e-6, `strip ${k} bent at ${idx}`);
    for (const s of f.stripFrames) {
      assert.ok(s.frontDark[idx]! < 0.005 && s.backDark[idx]! < 0.005, `dark residue at ${idx}`);
    }
  }
});

test("the page really curves in flight, and the free edge leads the spine side", () => {
  const mid = Math.floor(f.samples * 0.4);
  let maxBend = 0;
  for (let k = 1; k < TURN_STRIPS; k++) maxBend = Math.max(maxBend, Math.abs(f.stripFrames[k]!.rel[mid]!));
  assert.ok(maxBend > 1, "no curvature mid-turn");
  const last = f.stripFrames[TURN_STRIPS - 1]!.abs;
  const first = f.stripFrames[0]!.abs;
  assert.ok(last[mid]! > first[mid]!, "free edge should be ahead of the hinge");
});

test("all sampled values are finite and angles stay within 0..180", () => {
  for (const s of f.stripFrames) for (const key of ["rel", "abs", "frontDark", "frontSheen", "backDark", "backSheen"] as const) {
    for (const v of s[key]) assert.ok(Number.isFinite(v), key);
  }
  for (const s of f.stripFrames) for (const a of s.abs) assert.ok(a >= 0 && a <= 180);
  for (const v of [...f.under.scale, ...f.under.opacity, ...f.landing.scale, ...f.landing.opacity, ...f.tipX]) assert.ok(Number.isFinite(v));
});

test("each strip shows its front face before 90° and its back face after, never both", () => {
  for (const s of f.stripFrames) for (let i = 0; i < f.samples; i++) {
    const a = s.abs[i]!;
    if (a > 90) assert.equal(s.frontDark[i], 0); else assert.equal(s.backDark[i], 0);
  }
});
