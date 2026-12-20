"use client";

/**
 * Decorative secondary motion: hearts, petals, sparkles. Pure CSS (transform + opacity), few elements,
 * pointer-events none, hidden from assistive tech, and removed for reduced motion. Keep `count` low near text.
 */
type Kind = "heart" | "petal" | "sparkle";
const GLYPH: Record<Kind, string> = { heart: "♥", petal: "❀", sparkle: "✦" };
const COLORS = ["#FFB8A0", "#E28DA8", "#DCD3F5", "#E2BC76", "#F6D9E3"];

export function Floaters({ kind = "heart", count = 7, className = "", seed = 1, calm = false }: { kind?: Kind; count?: number; className?: string; seed?: number; calm?: boolean }) {
  return (
    <div aria-hidden className={`floaters pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      {Array.from({ length: count }).map((_, i) => {
        const r = (n: number) => ((Math.sin((i + 1) * 12.9898 * n + seed * 78.233) * 43758.5453) % 1 + 1) % 1;
        return (
          <span key={i} className={`floater floater-${kind} ${calm ? "floater-calm" : ""}`}
            style={{ left: `${6 + r(1) * 88}%`, fontSize: `${0.7 + r(2) * 0.9}rem`, color: COLORS[i % COLORS.length], animationDelay: `${-r(3) * 9}s`, animationDuration: `${(calm ? 12 : 8) + r(4) * 6}s`, ["--sway" as string]: `${(r(5) - 0.5) * 60}px` }}>
            {GLYPH[kind]}
          </span>
        );
      })}
    </div>
  );
}

/** Speech bubble that sits beside a character. Text is real text, so it is read by assistive tech and never baked into art. */
export function Bubble({ children, side = "left", className = "" }: { children: React.ReactNode; side?: "left" | "right"; className?: string }) {
  return <p className={`bubble bubble-${side} ${className}`}>{children}</p>;
}
