"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { buildTurn, TURN_SAMPLES, TURN_STRIPS, type TurnFrames } from "@/lib/motion/page-turn";

/**
 * A curved, two-sided paper leaf that turns over the spine (V5.9).
 *
 * The leaf is built from narrow hinged strips (see lib/motion/page-turn). Each strip carries its slice of the FRONT page on one face and
 * its slice of the BACK page on the reverse, so the page being turned really is the page you were reading, and the reverse shows the page
 * that lands. Rotation, curvature, shading, sheen and the shadows it throws are all precomputed samples played through the Web Animations
 * API (transform and opacity only, so they stay on the compositor). The leaf is decoration: it is inert and hidden from assistive technology,
 * and the book underneath commits the new page at the same pixels the leaf lands on, so there is never a blank frame or a jump.
 *
 * Geometry is always built for a leaf hinged on the LEFT edge of `rect` (a "next" turn on the right-hand page). A "previous" turn on a
 * spread is the same leaf mirrored about the spine (`mirror`), with its faces mirrored back so text reads correctly.
 */
export interface LeafRect { x: number; y: number; w: number; h: number } // percent of the book box
/** What the bare page looks like behind its content: either the measured crop of the book artwork (so the leaf matches the book exactly) or plain paper. */
export type Surface = { kind: "paper" } | { kind: "art"; src: string; rect: LeafRect };
export interface LeafProps {
  frontSurface?: Surface;
  backSurface?: Surface;
  /** content of the face that is visible first */
  front: React.ReactNode;
  /** content of the reverse; `null` renders blank paper */
  back: React.ReactNode | null;
  rect: LeafRect;
  /** the page area that the leaf lands on (shadow only) */
  landingRect: LeafRect;
  mirror?: boolean;
  /** play the turn backwards (used for "previous" on a single page) */
  reverse?: boolean;
  durationMs: number;
  /** scrollTop of the page being turned, so the copy matches what was on screen */
  frontScroll?: number;
  /** optional lifted-corner artwork (Asset 94D) carried by the free edge */
  corner?: { src: string; widthPct: number; aspect: number } | null;
  fadeOut?: boolean;
  /** padding of the page box as a percentage of the LEAF width, so the copy lays out exactly like the real page */
  padPct: number;
  /** extra padding (percent of leaf width) on the hinge side of the FRONT face / spine side of the BACK face, where the leaf runs on to the spine past the page's own margin */
  gutterPct?: number;
  perspective?: number;
  /** x position (percent of the book box) of the spine, the axis a mirrored leaf is reflected about */
  spineX?: number;
  onDone: () => void;
}

const PAPER = "url(/assets/paper-texture-640.webp)";
const frames: TurnFrames = buildTurn(TURN_STRIPS, TURN_SAMPLES);
const idx = (n: number) => Array.from({ length: n }, (_, i) => i);

export function PageLeaf({ front, back, rect, landingRect, mirror = false, reverse = false, durationMs, frontScroll = 0, corner = null, fadeOut = false, padPct, gutterPct = 0, perspective = 3600, spineX = 50, frontSurface = { kind: "paper" }, backSurface = { kind: "paper" }, onDone }: LeafProps) {
  const root = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const N = TURN_STRIPS;
  const order = useMemo(() => idx(TURN_SAMPLES).map((s) => (reverse ? TURN_SAMPLES - 1 - s : s)), [reverse]);
  const sample = <T,>(arr: T[]) => order.map((s) => arr[s]!);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const anims: Animation[] = [];
    const play = (node: Element | null, build: (s: number) => Keyframe) => {
      if (!node || typeof (node as HTMLElement).animate !== "function") return;
      const kf = idx(TURN_SAMPLES).map((i) => ({ ...build(i), offset: i / (TURN_SAMPLES - 1) }));
      anims.push((node as HTMLElement).animate(kf, { duration: durationMs, easing: "linear", fill: "both" }));
    };
    const strips = el.querySelectorAll<HTMLElement>("[data-strip]");
    strips.forEach((node, k) => {
      const f = frames.stripFrames[k]!;
      const rel = sample(f.rel);
      play(node, (i) => ({ transform: `rotateY(${-rel[i]!.toFixed(2)}deg)` }));
      play(node.querySelector("[data-fd]"), (i) => ({ opacity: sample(f.frontDark)[i]! }));
      play(node.querySelector("[data-fs]"), (i) => ({ opacity: sample(f.frontSheen)[i]! }));
      play(node.querySelector("[data-bd]"), (i) => ({ opacity: sample(f.backDark)[i]! }));
      play(node.querySelector("[data-bs]"), (i) => ({ opacity: sample(f.backSheen)[i]! }));
    });
    const under = el.querySelector("[data-shadow-under]"); const landing = el.querySelector("[data-shadow-landing]");
    play(under, (i) => ({ transform: `scaleX(${sample(frames.under.scale)[i]!.toFixed(3)})`, opacity: sample(frames.under.opacity)[i]! }));
    play(landing, (i) => ({ transform: `scaleX(${sample(frames.landing.scale)[i]!.toFixed(3)})`, opacity: sample(frames.landing.opacity)[i]! }));
    if (fadeOut) play(el, (i) => { const tt = i / (TURN_SAMPLES - 1); return { opacity: reverse ? (tt > 0.2 ? 1 : tt / 0.2) : tt < 0.8 ? 1 : 1 - (tt - 0.8) / 0.2 }; });
    let live = true;
    const finish = () => { if (live) { live = false; done.current(); } };
    Promise.all(anims.map((a) => a.finished)).then(finish, () => { /* cancelled on unmount */ });
    let safety = 0;
    const arm = () => { safety = window.setTimeout(() => { if (anims.some((a) => a.playState === "paused")) arm(); else finish(); }, durationMs * 3 + 400); };
    arm();
    return () => { live = false; window.clearTimeout(safety); anims.forEach((a) => { try { a.cancel(); } catch { /* already gone */ } }); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const surface = (sf: Surface): React.CSSProperties => sf.kind === "paper"
    ? { backgroundImage: PAPER, backgroundSize: "cover", backgroundColor: "#fffaf2" }
    : { backgroundImage: `url(${sf.src})`, backgroundRepeat: "no-repeat", backgroundSize: `${(100 / sf.rect.w) * 100}% ${(100 / sf.rect.h) * 100}%`, backgroundPosition: `${(sf.rect.x / (100 - sf.rect.w)) * 100}% ${(sf.rect.y / (100 - sf.rect.h)) * 100}%` };
  const face = (content: React.ReactNode, slice: number, mirrored: boolean, sf: Surface, side: "front" | "back", scroll = 0) => (
    <div className="absolute inset-y-0 left-0 overflow-hidden" style={{ right: "-0.8px" }}>
      <div className="absolute top-0 h-full" style={{ width: `${N * 100}%`, transform: `translateX(-${(slice * 100) / N}%)` }}>
        <div className="h-full w-full overflow-hidden" style={{ padding: `${padPct}%`, ...(gutterPct ? ((side === "front") !== mirrored ? { paddingLeft: `${padPct + gutterPct}%` } : { paddingRight: `${padPct + gutterPct}%` }) : {}), transform: mirrored ? "scaleX(-1)" : undefined, ...surface(sf), backgroundOrigin: "border-box" }}>
          <div style={{ height: "100%", transform: scroll ? `translateY(-${scroll}px)` : undefined }}>{content}</div>
        </div>
      </div>
    </div>
  );

  const strip = (k: number): React.ReactNode => (
    <div key={k} data-strip className="absolute top-0 h-full" style={{ left: k === 0 ? 0 : "100%", width: `${100 / (k === 0 ? N : 1)}%`, transformOrigin: "0% 50%", transformStyle: "preserve-3d", willChange: "transform" }}>
      {/* the strip box is 1/N of the leaf: strip 0 is sized against the leaf, nested strips against their parent (which is already 1/N wide) */}
      <div className="absolute inset-0" style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }}>
        {face(front, k, mirror, frontSurface, "front", frontScroll)}
        {k === N - 1 && corner && (
          // eslint-disable-next-line @next/next/no-img-element
          <img aria-hidden src={corner.src} alt="" draggable={false} className="pointer-events-none absolute bottom-0 right-0" style={{ width: "100%", mixBlendMode: "multiply", opacity: 0.9 }} />
        )}
        <div data-fd className="absolute inset-0" style={{ background: "#3a2433", opacity: 0 }} />
        <div data-fs className="absolute inset-0" style={{ background: "linear-gradient(100deg, rgba(255,250,240,.0), rgba(255,250,240,.9) 45%, rgba(255,250,240,0))", mixBlendMode: "soft-light", opacity: 0 }} />
        {k === 0 && <div className="absolute inset-y-0 left-0 w-[40%]" style={{ background: "linear-gradient(90deg, rgba(36,29,53,.22), transparent)" }} />}
      </div>
      <div className="absolute inset-0" style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden", transform: "rotateY(180deg)" }}>
        {back === null ? face(<div className="h-full" />, N - 1 - k, false, { kind: "paper" }, "back") : face(back, N - 1 - k, mirror, backSurface, "back")}
        <div data-bd className="absolute inset-0" style={{ background: "#3a2433", opacity: 0 }} />
        <div data-bs className="absolute inset-0" style={{ background: "linear-gradient(100deg, rgba(255,250,240,.0), rgba(255,250,240,.9) 45%, rgba(255,250,240,0))", mixBlendMode: "soft-light", opacity: 0 }} />
      </div>
      {k === N - 1 && <div aria-hidden className="absolute right-0 top-0 h-full" style={{ width: 2, background: "linear-gradient(90deg,#e8dccb,#cdbfa9)", transformOrigin: "100% 50%", transform: "rotateY(90deg)" }} />}
      {k < N - 1 && strip(k + 1)}
    </div>
  );

  return (
    <div ref={root} aria-hidden className="pointer-events-none absolute inset-0" inert style={{ perspective: `${perspective}px`, perspectiveOrigin: `${spineX}% 42%`, transformOrigin: `${spineX}% 50%`, transform: mirror ? "scaleX(-1)" : undefined, zIndex: 12 }} data-page-leaf data-mirror={mirror ? "1" : "0"} data-reverse={reverse ? "1" : "0"}>
      {/* the page that is being uncovered gets a soft shadow while the leaf lifts away from it */}
      <div className="absolute" style={{ left: `${rect.x}%`, top: `${rect.y}%`, width: `${rect.w}%`, height: `${rect.h}%`, overflow: "hidden" }}>
        <div data-shadow-under className="absolute inset-0" style={{ transformOrigin: "0% 50%", background: "radial-gradient(120% 90% at 0% 55%, rgba(36,29,53,.62), rgba(36,29,53,.22) 55%, rgba(36,29,53,0) 100%)", opacity: 0 }} />
      </div>
      {/* …and the page it is about to cover darkens beneath it as it comes down */}
      <div className="absolute" style={{ left: `${landingRect.x}%`, top: `${landingRect.y}%`, width: `${landingRect.w}%`, height: `${landingRect.h}%`, overflow: "hidden" }}>
        <div data-shadow-landing className="absolute inset-0" style={{ transformOrigin: "100% 50%", background: "radial-gradient(120% 90% at 100% 55%, rgba(36,29,53,.62), rgba(36,29,53,.2) 55%, rgba(36,29,53,0) 100%)", opacity: 0 }} />
      </div>
      <div data-leaf className="absolute" style={{ left: `${rect.x}%`, top: `${rect.y}%`, width: `${rect.w}%`, height: `${rect.h}%`, transformStyle: "preserve-3d" }}>
        {strip(0)}
      </div>
    </div>
  );
}
