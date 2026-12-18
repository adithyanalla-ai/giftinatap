"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Scratch-to-reveal using a lightweight canvas foil. The hidden content is always in the DOM
 * underneath and a plain "Reveal" button gives keyboard / assistive-tech users the same result.
 */
export function ScratchReveal({ children, foil = "#E2BC76", label = "Scratch to reveal", onReveal, className = "" }: { children: React.ReactNode; foil?: string; label?: string; onReveal?: () => void; className?: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [done, setDone] = useState(false);
  const drawing = useRef(false);
  const last = useRef(0);

  const paint = useCallback(() => {
    const c = canvas.current, w = wrap.current;
    if (!c || !w) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const { width, height } = w.getBoundingClientRect();
    c.width = Math.round(width * dpr);
    c.height = Math.round(height * dpr);
    const ctx = c.getContext("2d")!;
    ctx.globalCompositeOperation = "source-over";
    const g = ctx.createLinearGradient(0, 0, c.width, c.height);
    g.addColorStop(0, foil); g.addColorStop(0.5, "#f6e3b8"); g.addColorStop(1, foil);
    ctx.fillStyle = g; ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = "rgba(36,29,53,0.55)";
    ctx.font = `600 ${Math.round(14 * dpr)}px Poppins, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(label.toUpperCase(), c.width / 2, c.height / 2);
  }, [foil, label]);

  useEffect(() => {
    paint();
    const ro = new ResizeObserver(() => { if (!done) paint(); });
    if (wrap.current) ro.observe(wrap.current);
    return () => ro.disconnect();
  }, [paint, done]);

  const reveal = useCallback(() => { setDone(true); onReveal?.(); }, [onReveal]);

  const scratch = (e: React.PointerEvent) => {
    if (!drawing.current || done) return;
    const c = canvas.current!;
    const r = c.getBoundingClientRect();
    const dpr = c.width / r.width;
    const ctx = c.getContext("2d")!;
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.arc((e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr, 22 * dpr, 0, Math.PI * 2);
    ctx.fill();
    const now = performance.now();
    if (now - last.current > 250) { // sample coverage occasionally (cheap)
      last.current = now;
      const d = ctx.getImageData(0, 0, c.width, c.height, { colorSpace: "srgb" }).data;
      let clear = 0;
      for (let i = 3; i < d.length; i += 4 * 24) if (d[i] === 0) clear++;
      if (clear / (d.length / (4 * 24)) > 0.5) reveal();
    }
  };

  return (
    <div className={className}>
      <div ref={wrap} className="relative overflow-hidden rounded-2xl">
        <div>{children}</div>
        {!done && (
          <canvas
            ref={canvas}
            aria-hidden
            className="absolute inset-0 h-full w-full touch-none cursor-crosshair"
            onPointerDown={(e) => { drawing.current = true; (e.target as HTMLElement).setPointerCapture(e.pointerId); scratch(e); }}
            onPointerMove={scratch}
            onPointerUp={() => { drawing.current = false; }}
            onPointerCancel={() => { drawing.current = false; }}
          />
        )}
      </div>
      {!done && (
        <button type="button" onClick={reveal} className="mt-3 text-sm font-medium underline underline-offset-4">Reveal without scratching</button>
      )}
    </div>
  );
}
