"use client";

import Image from "next/image";
import { useState } from "react";
import { usePrefersReducedMotion } from "@/components/ui/hooks";

/**
 * Satin curtains (one supplied panel + its mirror) drawn aside to reveal content.
 * Content stays in the DOM and readable by assistive tech; a plain button draws the curtains.
 */
export function CurtainReveal({ children, label = "Draw the curtains", className = "" }: { children: React.ReactNode; label?: string; className?: string }) {
  const reduced = usePrefersReducedMotion();
  const [open, setOpen] = useState(false);
  const t = reduced ? "0.01s" : "1.5s";
  const ease = "cubic-bezier(0.55, 0.05, 0.25, 1)";
  return (
    <div className={`relative overflow-hidden rounded-[1.6rem] ${className}`}>
      <div>{children}</div>
      {([
        { side: "left", mirror: false, x: -100, pos: "left-0" },
        { side: "right", mirror: true, x: 100, pos: "right-0" },
      ] as const).map((c) => (
        <div
          key={c.side}
          aria-hidden
          className={`pointer-events-none absolute top-0 h-full w-1/2 overflow-hidden ${c.pos}`}
          style={{ transform: `translate3d(${open ? c.x : 0}%,0,0) scaleX(${open ? 0.5 : 1})`, transformOrigin: c.side === "left" ? "0 50%" : "100% 50%", transition: `transform ${t} ${ease}`, background: "linear-gradient(90deg,#f2a98e,#ffb8a0 50%,#e99a7c)" }}
        >
          <Image src="/assets/v2/curtain-640.webp" alt="" width={640} height={1456} sizes="200px" className="h-full w-full object-cover" style={{ transform: c.mirror ? "scaleX(-1)" : undefined }} />
        </div>
      ))}
      {!open && (
        <button type="button" onClick={() => setOpen(true)} className="absolute inset-0 z-10 flex items-center justify-center">
          <span className="rounded-full bg-ivory/95 px-5 py-2.5 text-sm font-medium text-plum shadow-object">{label}</span>
        </button>
      )}
    </div>
  );
}
