"use client";

import { sfx } from "@/lib/sound";
import { useState } from "react";
import { Floaters } from "@/components/character/Floaters";
import { Character, pose } from "@/components/character/Character";
import { Art } from "@/components/ui/Art";
import { Unveil } from "@/components/scroll";
import { Confetti, accentVars, x, type TemplateProps } from "./shared";
import { Chapter, Glow, Letter, PolaroidDeck, TapHearts, lines } from "./v3/kit";
import { usePhotos } from "./media";

/** Reasons You're Special: open the gift, find every heart (any count from 1 to 24), then meet a surprise. */
export function ReasonsYoureSpecial({ content: c }: TemplateProps) {
  const photos = usePhotos(c);
  const reasons = lines(x(c, "reasons"));
  const dates = lines(x(c, "photoDates"), 12);
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const [burst, setBurst] = useState(0);
  const to = c.recipientName || "you";
  return (
    <div className="min-h-[100dvh] text-ivory" style={{ ...accentVars(c.accent), background: "linear-gradient(180deg,#241d35 0%,#3b2a57 40%,#6b3657 80%,#3b2a57 100%)" }}>
      <Confetti burst={burst} />
      <Chapter tall label="A gift" className="text-center">
        <Floaters kind="sparkle" count={7} seed={31} />
        <Glow className="left-1/2 top-1/4 -translate-x-1/2" color="rgba(226,188,118,.4)" />
        <div className="mx-auto flex max-w-md flex-col items-center">
          <p className="hand text-3xl text-[#e2bc76]">for {to}</p>
          <button type="button" data-intro-gate aria-label={open ? "The gift is open" : "Tap to open the gift"} onClick={() => { sfx("giftOpen"); setOpen(true); }} disabled={open} className={`relative mt-2 w-[min(70vw,16rem)] transition-transform duration-700 ${open ? "scale-110" : "hover:scale-105"}`}>
            <Art asset={open ? "giftBoxOpen" : "giftBoxClosed"} sizes="256px" priority />
          </button>
          <h1 className="mt-4 font-heading text-[clamp(2.2rem,9vw,4rem)] leading-tight"><Unveil text={x(c, "title", "Reasons you're special")} /></h1>
          {!open ? <p className="mt-2 text-ivory/75">Tap the box</p> : <p className="note-in mt-2 text-ivory/80" role="status">Scroll down. The reasons are floating around.</p>}
        </div>
      </Chapter>

      {open && (
        <>
          {reasons.length > 0 && (
            <Chapter label="The reasons" className="text-center">
              <Floaters kind="heart" count={Math.min(8, 3 + reasons.length)} seed={33} calm />
              <h2 className="mb-7 font-heading text-[clamp(1.8rem,5vw,2.8rem)]">{x(c, "reasonsTitle", "Find every one")}</h2>
              <TapHearts items={reasons} tone="dark" noun="reason" onAll={() => { setAll(true); setBurst((b) => b + 1); }} />
            </Chapter>
          )}
          {photos.length > 0 && (
            <Chapter label="Memories" className="bg-white/5">
              <div className="mx-auto max-w-5xl text-center">
                <p className="hand text-3xl text-[#ffb8a0]">proof</p>
                <h2 className="mb-9 font-heading text-[clamp(1.8rem,5vw,2.7rem)]">{x(c, "galleryTitle", "Moments that made me notice")}</h2>
                <PolaroidDeck photos={photos} dates={dates} tone="dark" />
              </div>
            </Chapter>
          )}
          <Chapter label="A surprise" className="text-center">
            <div className="mx-auto flex max-w-md flex-col items-center">
              {all || reasons.length === 0 ? (
                <>
                  <Character source={pose("gifts", [6, 7, 8], 1100)} width="min(80vw,24rem)" enter="pop" motion="hop" />
                  <p className="note-in mt-3 font-heading text-2xl italic text-[#f6d9e3]" role="status">{x(c, "surpriseLine", "You found them all. There are a hundred more.")}</p>
                </>
              ) : (
                <>
                  <Character source={pose("peek", [0, 1], 1800)} width="min(40vw,9rem)" motion="sway" />
                  <p className="mt-3 text-ivory/80">Someone is waiting for you to find every heart…</p>
                </>
              )}
            </div>
          </Chapter>
          <Chapter label="A letter"><Letter tone="dark" to={to} body={c.message} from={c.senderName ? `— ${c.senderName}` : undefined} /></Chapter>
        </>
      )}
    </div>
  );
}
