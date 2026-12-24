"use client";

import Link from "next/link";
import { useRef } from "react";
import { Reveal } from "@/components/ui/Reveal";
import { WeddingEntrance } from "@/components/experience/WeddingEntrance";
import { useScene } from "@/components/experience/useScene";
import { usePrefersReducedMotion } from "@/components/ui/hooks";
import { FilterLink } from "./FilterLink";
import { EnquiryDialog } from "@/components/forms/EnquiryDialog";
import { getTemplate } from "@/lib/templates/registry";
import { formatLongDate, formatTime } from "@/lib/format";
import { envSrc } from "@/lib/v5";

/**
 * Homepage wedding showcase: ONE immersive doorway that dominates the section. Tap to enter → warm light at the seam →
 * doors swing from their outer hinges → the camera moves into the mandap → the sample invitation appears inside the venue
 * with a clear next action. Skip and replay are always available; the information is never gated behind the animation.
 */
export function WeddingWorld() {
  const sacred = getTemplate("sacred-beginnings")!;
  const c = sacred.sample;
  const reduced = usePrefersReducedMotion();
  const scene = useScene({ reduced });
  const stage = useRef<HTMLDivElement>(null);
  const x = (k: string) => c.extras[k] ?? "";

  return (
    <section id="wedding" aria-labelledby="wedding-title" className="relative overflow-hidden pb-10 pt-12 sm:pb-14 sm:pt-16" style={{ background: "linear-gradient(180deg,#fff8f0,#f7e8d4 50%,#fff8f0)" }}>
      <div className="relative">
        <Reveal className="mx-auto max-w-3xl px-5 text-center">
          <p className="text-[0.78rem] font-medium uppercase tracking-[0.24em] text-gold-deep">Wedding World</p>
          <h2 id="wedding-title" className="mt-3 text-[clamp(2.3rem,5.6vw,4.2rem)] font-medium leading-[1.03] text-midnight">
            Your forever deserves its own <em className="italic text-gold-deep">little world.</em>
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-base text-charcoal/80 sm:text-lg">
            Wedding and engagement invitations that carry every detail your guests need, in a space that feels like the day itself.
          </p>
        </Reveal>

        <Reveal delay={100} className="mt-8">
          {/* edge-to-edge: entering the hall, not opening a picture inside a card */}
          <div ref={stage} data-testid="wedding-stage" className="relative mx-auto h-[min(88svh,820px)] w-full overflow-hidden sm:h-[min(86svh,860px)]">
            <WeddingEntrance
              contained
              scene={scene}
              backdrop={envSrc("sacred", 1448)}
              zoom={1.32}
              names={[x("partner1"), x("partner2")]}
              kicker="Wedding invitation · sample"
              script={x("scriptTitle")}
              message="With the blessings of our elders, we joyfully invite you to celebrate our wedding."
              dateText={c.eventDate ? formatLongDate(c.eventDate) : ""}
              timeText={c.eventTime ? formatTime(c.eventTime) : ""}
              actions={
                <>
                  <Link href="/create/sacred-beginnings" className="btn btn-gold !min-h-11 !px-5 !py-2 text-sm">Personalise this invitation</Link>
                  <Link href="/preview/sacred-beginnings" className="btn !min-h-11 !border !border-[#e2bc76]/70 !px-5 !py-2 text-sm !text-[#fdf3e3] hover:!bg-white/10">Explore the full invitation</Link>
                </>
              }
            />
          </div>
          <p className="mt-3 px-5 text-center text-xs text-charcoal/75">Sample invitation · fictional names, dates and venue</p>
        </Reveal>

        <Reveal delay={160} className="mt-6 flex flex-wrap px-5 items-center justify-center gap-3">
          <FilterLink occasion="wedding" className="btn btn-primary">Explore Wedding Experiences</FilterLink>
          <Link href="/packs/wedding-story-pack" className="btn btn-ghost">The Wedding Story Pack</Link>
          <EnquiryDialog label="Ask about a custom invitation" type="wedding-enquiry" title="Wedding invitation enquiry" intro="Tell us about your celebration. Only what you type here is sent." className="btn btn-ghost" />
        </Reveal>
      </div>
    </section>
  );
}
