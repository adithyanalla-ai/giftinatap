"use client";

import { sfx } from "@/lib/sound";
import { useState } from "react";
import { Floaters } from "@/components/character/Floaters";
import { Character, pose } from "@/components/character/Character";
import { Env } from "@/components/scene/Env";
import { CrystalHearts } from "@/components/scene/CrystalHearts";
import { StationeryLetter } from "@/components/scene/Stationery";
import { CHEST, v5 } from "@/lib/v5";
import { Unveil } from "@/components/scroll";
import { Confetti, accentVars, x, type TemplateProps } from "./shared";
import { Chapter, Glow, PolaroidDeck, lines } from "./v3/kit";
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
    <div className="relative isolate min-h-[100dvh] text-ivory" style={{ ...accentVars(c.accent), background: "#241d35" }}>
      <Confetti burst={burst} />
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10">
        <Env name="secret" position="50% 40%" className="!-z-0 opacity-80" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#241d35]/70 via-[#3b2a57]/55 to-[#241d35]/85" />
      </div>
      <Chapter tall label="A gift" className="text-center">
        <Floaters kind="sparkle" count={7} seed={31} />
        <Glow className="left-1/2 top-1/4 -translate-x-1/2" color="rgba(226,188,118,.4)" />
        <div className="mx-auto flex max-w-md flex-col items-center">
          <p className="hand text-3xl text-[#e2bc76]">for {to}</p>
          <div className="v5-stage relative mt-6 w-[min(88vw,30rem)]" style={{ aspectRatio: `${CHEST.w} / ${CHEST.h}` }} data-chest={open ? "open" : "locked"}>
            <div aria-hidden className="absolute inset-x-[6%] -bottom-[3%] h-[10%] rounded-[50%] bg-black/45 blur-xl" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={v5("chest-base")} alt="" aria-hidden draggable={false} className="v5-layer" width={CHEST.w} height={CHEST.h} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={v5("chest-glow")} alt="" aria-hidden draggable={false} className="v5-layer chest-glow" style={{ left: "17%", top: "-30%", width: "62%", height: "auto" }} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={v5("chest-lid")} alt="" aria-hidden draggable={false} className="v5-layer chest-lid" width={CHEST.w} height={CHEST.h} />
            <button type="button" data-intro-gate aria-label={open ? "The chest is open" : "Tap to open the chest"} onClick={() => { sfx("giftOpen"); setOpen(true); setBurst((b) => b + 1); }} disabled={open} className="absolute inset-[8%_6%_6%_6%] z-10 rounded-3xl" />
          </div>
          <h1 className="mt-4 font-heading text-[clamp(2.2rem,9vw,4rem)] leading-tight"><Unveil text={x(c, "title", "Reasons you're special")} /></h1>
          {!open ? <p className="mt-2 text-ivory/85">Tap the chest to open it</p> : <p className="note-in mt-2 text-ivory/80" role="status">Scroll down. Every crystal heart holds a reason.</p>}
        </div>
      </Chapter>

      {open && (
        <>
          {reasons.length > 0 && (
            <Chapter label="The reasons" className="text-center">
              <Floaters kind="heart" count={Math.min(8, 3 + reasons.length)} seed={33} calm />
              <h2 className="mb-7 font-heading text-[clamp(1.8rem,5vw,2.8rem)]">{x(c, "reasonsTitle", "Find every one")}</h2>
              <CrystalHearts items={reasons} onAll={() => { setAll(true); setBurst((b) => b + 1); }} />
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
          <Chapter label="A letter"><StationeryLetter to={to} body={c.message} from={c.senderName ? `— ${c.senderName}` : undefined} /></Chapter>
        </>
      )}
    </div>
  );
}
