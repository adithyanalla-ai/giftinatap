"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Sprite } from "@/components/ui/Art";
import { Reveal } from "@/components/ui/Reveal";
import { EnvelopeReveal, type EnvelopeHandle } from "@/components/experience/EnvelopeReveal";
import { brand } from "@/lib/brand";

export function FinalSurprise() {
  const env = useRef<EnvelopeHandle>(null);
  const [showCta, setShowCta] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  /** The sticky header must never cover the rising flap: nudge the envelope into the clear if it sits under it. */
  const keepFlapClear = () => {
    const r = wrap.current?.getBoundingClientRect(); if (!r) return;
    const need = 88 - r.top;
    if (need > 0) window.scrollBy({ top: -need - 8, behavior: "smooth" });
  };

  return (
    <section
      id="final-surprise"
      aria-labelledby="final-title"
      className="relative overflow-hidden px-5 pb-16 pt-14 sm:px-8 sm:pb-20 sm:pt-20"
      style={{ background: "linear-gradient(180deg,#fff8f0 0%, #f6d9e3 55%, #dcd3f5 140%)" }}
    >
      <div className="mx-auto max-w-3xl text-center">
        <Reveal>
          <p className="text-[0.78rem] font-medium uppercase tracking-[0.22em] text-plum/85">The final surprise</p>
          <h2 id="final-title" className="mt-3 text-4xl font-medium leading-[1.05] text-midnight sm:text-5xl lg:text-6xl">
            Someone is waiting for their <em className="italic text-plum">little surprise.</em>
          </h2>
        </Reveal>

        <div ref={wrap} className="relative mt-6">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[16%]">
            {[
              { n: "el-star-gold", l: 8, t: 40, w: 7, d: "0s" },
              { n: "el-heart-pink", l: 84, t: 22, w: 8, d: "-2s" },
              { n: "el-sparkle", l: 22, t: 6, w: 4, d: "-1s" },
              { n: "el-flower-pink", l: 90, t: 70, w: 7, d: "-3s" },
            ].map((s) => (
              <span key={s.n} className="float absolute block" style={{ left: `${s.l}%`, top: `${s.t}%`, width: `${s.w}%`, ["--delay" as string]: s.d, ["--amp" as string]: "8px" }}>
                <Sprite name={s.n} sizes="48px" className="h-auto w-full" />
              </span>
            ))}
          </div>
          <EnvelopeReveal ref={env} onOpening={keepFlapClear} onOpened={() => setShowCta(true)} onReset={() => setShowCta(false)}>
            <p className="hand text-[4.8cqw] leading-none text-plum">Dear you,</p>
            <p className="mt-[2.4cqw] font-heading text-[4.6cqw] italic leading-[1.25] text-midnight">
              The best gifts aren&apos;t always things. Sometimes, they&apos;re feelings.
            </p>
            <p className="hand mt-[2.6cqw] text-[4.3cqw] leading-none text-plum/80">with love, {brand.brandName}</p>
          </EnvelopeReveal>
        </div>

        <div className="mt-14 min-h-[7.5rem]" role="status" aria-live="polite">
          <p className="sr-only">{showCta ? "The best gifts aren't always things. Sometimes, they're feelings." : ""}</p>
          <div className="transition-all duration-700 [transition-timing-function:var(--ease-soft)]" style={{ opacity: showCta ? 1 : 0, transform: showCta ? "none" : "translateY(10px)", visibility: showCta ? "visible" : "hidden" }}>
            <Link href="/#collection" className="btn btn-primary !px-8 !py-3.5 text-base">Create a Gift</Link>
            <div className="mt-3">
              <button type="button" onClick={() => env.current?.reset()} className="text-sm text-plum underline-offset-4 hover:underline">Close the envelope</button>
            </div>
          </div>
        </div>

        {/* The CTA stays usable even if the animation is skipped. */}
        {!showCta && (
          <p className="mt-2 text-sm text-charcoal/75">
            Prefer to skip? <Link href="/#collection" className="text-plum underline underline-offset-4">Create a Gift</Link>
          </p>
        )}
      </div>
    </section>
  );
}
