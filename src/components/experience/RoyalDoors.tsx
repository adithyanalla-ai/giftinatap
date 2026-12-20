"use client";

import Image from "next/image";
import { sfx } from "@/lib/sound";
import { useState } from "react";
import { usePrefersReducedMotion } from "@/components/ui/hooks";
import { Burst } from "./Burst";

/**
 * Royal double doors. Both leaves were normalised to an identical visible size
 * (626x1699, see scripts/build-v2-assets.py) so the meeting edge is exact.
 * Left leaf hinges on its left edge, right leaf on its right edge; both swing
 * away from the viewer in real CSS perspective. The wedding environment sits behind.
 */
const LEAF_W = 626;
const LEAF_H = 1699;

export function RoyalDoors({ backdrop = "/assets/world-wedding-960.webp", backdropAlt = "The wedding pavilion revealed behind the doors", label = "Open the doors", dark = false, onOpen }: { backdrop?: string; backdropAlt?: string; label?: string; dark?: boolean; onOpen?: (open: boolean) => void }) {
  const reduced = usePrefersReducedMotion();
  const [open, setOpen] = useState(false);
  const [run, setRun] = useState(0);
  const toggle = () => {
    sfx("door");
    const n = !open;
    setOpen(n);
    if (n) setRun((r) => r + 1);
    onOpen?.(n);
  };
  const ease = "cubic-bezier(0.34, 1.12, 0.5, 1)";
  const dur = reduced ? "0.01s" : "1.7s";
  const ang = 78;

  return (
    <div className="relative mx-auto w-[min(100%,420px)]">
      <div className="relative" style={{ perspective: "1400px", aspectRatio: `${LEAF_W * 2} / ${LEAF_H}` }}>
        {/* warm light spilling out when the doors open */}
        <div aria-hidden className="pointer-events-none absolute -inset-[18%] rounded-full transition-opacity duration-[1600ms]" style={{ background: "radial-gradient(closest-side, rgba(255,214,150,0.7), rgba(255,184,160,0) 70%)", opacity: open ? 1 : 0 }} />

        {/* casing */}
        <div className="absolute -inset-[2.4%] rounded-t-[2.2rem] rounded-b-md" style={{ background: "linear-gradient(145deg,#f3dc9f,#c9a24e 45%,#f1dc9d)", boxShadow: "0 40px 50px -30px rgba(107,54,87,0.55)" }} />
        <div className="absolute inset-0 overflow-hidden rounded-t-[1.6rem] bg-midnight">
          <Image src={backdrop} alt={open ? backdropAlt : ""} fill sizes="(min-width:1024px) 420px, 90vw" className="object-cover" style={{ transform: open ? "scale(1.02)" : "scale(1.22)", transition: `transform ${dur} ${ease}` }} />
          {open && !reduced && <PetalDrift key={run} />}
          {open && !reduced && <Burst key={`b${run}`} count={18} spread={110} className="left-1/2 top-[55%]" />}
        </div>

        {/* leaves */}
        {([
          { side: "left", src: "/assets/v2/door-left.webp", origin: "0% 50%", rot: ang, pos: "left-0" },
          { side: "right", src: "/assets/v2/door-right.webp", origin: "100% 50%", rot: -ang, pos: "right-0" },
        ] as const).map((d) => (
          <div
            key={d.side}
            aria-hidden
            className={`absolute top-0 h-full w-1/2 overflow-hidden rounded-t-[1.6rem] ${d.pos}`}
            style={{
              transformOrigin: d.origin,
              transform: `rotateY(${open ? d.rot : 0}deg)`,
              transition: `transform ${dur} ${ease}`,
              transformStyle: "preserve-3d",
              willChange: "transform",
              backfaceVisibility: "hidden",
            }}
          >
            <Image src={d.src} alt="" width={626} height={1699} sizes="210px" className="h-full w-full object-fill" priority={false} />
            <span className="absolute inset-0" style={{ background: "linear-gradient(90deg, rgba(36,29,53,0.0), rgba(36,29,53,0.5))", opacity: open ? 1 : 0, transition: `opacity ${dur} ease` }} />
          </div>
        ))}

        <button
          type="button"
          onClick={toggle}
          aria-pressed={open}
          className={`absolute inset-0 z-10 flex items-end justify-center rounded-t-[1.6rem] pb-[8%] outline-offset-8 ${open ? "pointer-events-none opacity-0" : ""}`}
          aria-label={open ? "Close the doors" : label}
        >
          <span className="rounded-full bg-plum px-5 py-2.5 text-sm font-medium text-ivory shadow-object transition-transform active:scale-95">{label}</span>
        </button>
      </div>

      <div className="mt-8 h-11 text-center">
        <button type="button" onClick={toggle} tabIndex={open ? 0 : -1} aria-hidden={!open} className={`btn ${dark ? "btn-light" : "btn-ghost"} !min-h-11 !px-5 !py-2 text-sm transition-opacity ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}>Close the doors</button>
      </div>
    </div>
  );
}

const PETALS = [1, 3, 5, 7, 2, 8, 4, 6];
export function PetalDrift() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {PETALS.map((n, i) => (
        <span key={i} className="petal absolute top-0 block" style={{ left: `${8 + i * 11}%`, width: 20 + (i % 3) * 8, ["--delay" as string]: `${i * 0.5}s`, ["--dur" as string]: `${8 + (i % 4)}s`, ["--sway" as string]: `${i % 2 ? 40 : -40}px`, opacity: 0.9 }}>
          <Image src={`/assets/v2/petal-${n}.webp`} alt="" width={160} height={160} sizes="32px" className="h-auto w-full" />
        </span>
      ))}
    </div>
  );
}
