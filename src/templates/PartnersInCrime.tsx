"use client";

import { Backdrop } from "@/components/scene/Backdrop";
import { StationeryLetter } from "@/components/scene/Stationery";

import { useEffect, useState } from "react";
import { Bubble, Floaters } from "@/components/character/Floaters";
import { Character, pose } from "@/components/character/Character";
import { Depth, Unveil } from "@/components/scroll";
import { accentVars, x, type TemplateProps } from "./shared";
import { Chapter, FlipCards, PolaroidDeck, lines, pairs, useStepper } from "./v3/kit";
import { usePhotos } from "./media";
import { sfx } from "@/lib/sound";
import { Photobooth } from "@/components/photobooth/Photobooth";
import { usePhotobooth } from "@/components/photobooth/context";
import type { PhotoSlot } from "@/lib/templates/types";

/** Partners in Crime: energetic but controlled. Every character moment is a tap, none loops loudly. */
export function PartnersInCrime({ content: c }: TemplateProps) {
  const gift = usePhotos(c);
  const { mode } = usePhotobooth();
  const [booth, setBooth] = useState(false);
  // A photobooth photo taken in this visit. In the studio it is saved into the gift's own photos instead,
  // so this temporary copy exists only for sample previews and recipients (never saved, never uploaded).
  const [mine, setMine] = useState<PhotoSlot | null>(null);
  useEffect(() => () => { if (mine?.src) URL.revokeObjectURL(mine.src); }, [mine]);
  const takeMine = (blob: Blob, caption: string) => {
    if (mode !== "studio") setMine({ id: "booth", src: URL.createObjectURL(blob), caption: caption || "Just now, together" });
    selfie.play();
  };
  const photos = mine ? [mine, ...gift] : gift;
  const jokes = pairs(x(c, "jokes"));
  const dates = [...(mine ? ["Just now"] : []), ...lines(x(c, "photoDates"), 12)];
  const hf = useStepper(4, 320, "highFive", 2);
  const selfie = useStepper(9, 360);
  const swap = useStepper(9, 380, "swap", 4);
  const [snacks, setSnacks] = useState(0);
  const to = c.recipientName || "you";
  const sayings = lines(x(c, "snackLines"), 6);
  return (
    <div className="relative isolate min-h-[100dvh] text-midnight" style={{ ...accentVars(c.accent), background: "#f6d9e3" }}>
      <Backdrop name="partners" priority position="50% 50%" veil="linear-gradient(180deg, rgba(255,233,220,.5), rgba(246,217,227,.55))" />
      {/* 1. High-five intro */}
      <Chapter tall label="Hello" className="text-center">
        <Floaters kind="sparkle" count={8} seed={11} />
        <div className="mx-auto flex max-w-xl flex-col items-center">
          <Bubble side="right" className="mb-3">{hf.done ? "Boom. Official." : x(c, "greeting", "Oi, partner!")}</Bubble>
          <Character source={pose("highfive", [0, 1, 2, 3])} step={hf.step} width="min(84vw,27rem)" enter="pop" motion="bob" priority />
          <h1 className="mt-4 font-heading text-[clamp(2.4rem,10vw,4.6rem)] leading-[1.03] text-plum"><Unveil text={x(c, "title", `${to}, we need to talk`)} /></h1>
          <p className="mt-3 text-charcoal/80">{x(c, "intro", "About how ridiculous (and wonderful) we are together.")}</p>
          <button type="button" className="btn btn-gold mt-6" onClick={hf.done ? hf.reset : hf.play} disabled={hf.running}>{hf.done ? "Again!" : "High five"}</button>
        </div>
      </Chapter>

      {/* 2. Snacks */}
      <Chapter label="Snack break" className="text-center">
        <div className="mx-auto grid max-w-5xl items-center gap-6 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:gap-10">
          <Depth depth={-20} className="mx-auto w-full max-w-[27rem]"><Character source={pose("snacks", [0, 1, 2, 3, 4, 5, 6, 7, 8])} step={Math.min(8, snacks * 2)} width="100%" enter="left" motion="breathe" /></Depth>
          <div className="mt-2 min-w-0 md:mt-0 md:text-left">
            <p className="hand text-3xl text-plum">emergency meeting</p>
            <h2 className="font-heading text-[clamp(1.8rem,5vw,2.8rem)]">{x(c, "snackTitle", "Snacks first. Always.")}</h2>
            <p className="mt-3 min-h-[3.5rem] font-heading text-xl italic text-charcoal/85" aria-live="polite">{snacks === 0 ? "Tap to pass the bowl." : sayings.length ? sayings[(snacks - 1) % sayings.length] : "Shared snacks taste better. That's science."}</p>
            <button type="button" className="btn btn-ghost mt-3 !min-h-11" onClick={() => { if (snacks < 4) sfx("crunch"); setSnacks((s) => (s >= 4 ? 0 : s + 1)); }}>{snacks >= 4 ? "Start over" : "Share a snack"}</button>
          </div>
        </div>
      </Chapter>

      {/* 3. Album */}
      {photos.length > 0 && (
        <Chapter label="The album" className="bg-white/35">
          <div className="mx-auto max-w-5xl text-center">
            <p className="hand text-3xl text-plum">evidence</p>
            <h2 className="mb-10 font-heading text-[clamp(1.8rem,5vw,2.8rem)]">{x(c, "albumTitle", "Exhibit A through Z")}</h2>
            <PolaroidDeck photos={photos} dates={dates} />
          </div>
        </Chapter>
      )}

      {/* 4. Selfie */}
      <Chapter label="Selfie" className="text-center">
        <div className="mx-auto flex max-w-md flex-col items-center">
          <Character source={pose("selfie", [0, 1, 2, 3, 4, 5, 6, 7, 8])} step={selfie.step} width="min(82vw,25rem)" motion="breathe" enter="right" />
          <h2 className="mt-3 font-heading text-3xl text-plum">{selfie.done ? "Framed forever" : "Selfie time"}</h2>
          <p className="mt-1 text-charcoal/75">{selfie.done ? x(c, "selfieNote", "Best photo we never actually took.") : "Squish in. Tap when ready."}</p>
          <button type="button" data-testid="say-cheese" className="btn btn-gold mt-4" onClick={() => setBooth(true)} disabled={selfie.running}>{selfie.running ? "Smile…" : mine ? "Take another" : "Say cheese"}</button>
          {mine && (
            <figure data-testid="booth-souvenir" className="mt-6 w-48 rotate-[-2deg] bg-[#fffdf9] p-2 pb-3 shadow-object">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mine.src} alt={mine.caption} className="aspect-[5/4] w-full object-cover" />
              <figcaption className="hand mt-1 truncate text-center text-xl text-plum">{mine.caption}</figcaption>
            </figure>
          )}
          {mine && <button type="button" className="mt-3 min-h-11 text-sm text-plum underline underline-offset-4" onClick={() => setMine(null)}>Remove this photo</button>}
          <Photobooth open={booth} onClose={() => setBooth(false)} onUse={takeMine} />
        </div>
      </Chapter>

      {/* 5. Inside jokes */}
      {jokes.length > 0 && (
        <Chapter label="Inside jokes">
          <div className="mx-auto max-w-4xl text-center">
            <p className="hand text-3xl text-plum">classified</p>
            <h2 className="mb-7 font-heading text-[clamp(1.8rem,5vw,2.8rem)]">{x(c, "jokesTitle", "Only we get these")}</h2>
            <FlipCards items={jokes} />
          </div>
        </Chapter>
      )}

      {/* 6. Gift exchange */}
      <Chapter label="Gift swap" className="text-center">
        <Floaters kind="sparkle" count={swap.done ? 8 : 0} seed={13} />
        <div className="mx-auto flex max-w-md flex-col items-center">
          <Character source={pose("gifts", [0, 1, 2, 3, 4, 5, 6, 7, 8])} step={swap.step} width="min(82vw,25rem)" motion="breathe" />
          <h2 className="mt-3 font-heading text-3xl text-plum">{swap.done ? "Best swap ever" : "Gift exchange"}</h2>
          <p className="mt-1 text-charcoal/80">{swap.done ? x(c, "giftNote", "The real gift is that you exist. (Cheesy, but true.)") : "On three. One… two…"}</p>
          <button type="button" className="btn btn-gold mt-4" onClick={swap.done ? swap.reset : swap.play} disabled={swap.running}>{swap.done ? "Swap again" : "Swap!"}</button>
        </div>
      </Chapter>

      {/* 7. Letter */}
      <Chapter label="A letter"><StationeryLetter to={to} body={c.message} from={c.senderName ? `Your partner in crime, ${c.senderName}` : undefined} /></Chapter>
    </div>
  );
}
