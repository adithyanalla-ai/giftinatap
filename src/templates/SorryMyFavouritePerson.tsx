"use client";

import { Backdrop } from "@/components/scene/Backdrop";
import { StationeryLetter } from "@/components/scene/Stationery";

import { Floaters } from "@/components/character/Floaters";
import { Character, pose } from "@/components/character/Character";
import { Unveil } from "@/components/scroll";
import { accentVars, x, type TemplateProps } from "./shared";
import { Chapter, Glow, PolaroidDeck, lines } from "./v3/kit";
import { usePhotos } from "./media";

/**
 * Sorry, My Favourite Person. Soft light, slow movement, no countdowns and no buttons that ask for an answer.
 * Nothing here pressures forgiveness; the closing line says so out loud.
 */
export function SorryMyFavouritePerson({ content: c }: TemplateProps) {
  const photos = usePhotos(c);
  const dates = lines(x(c, "photoDates"), 12);
  const to = c.recipientName || "you";
  return (
    <div className="relative isolate min-h-[100dvh] text-midnight" style={{ ...accentVars(c.accent), background: "#efe9fb" }}>
      {/* calm, desaturated treatment of the same room: quiet, with no urgency */}
      <Backdrop name="favourite" priority position="50% 50%" filter="saturate(.4) brightness(1.04)" veil="linear-gradient(180deg, rgba(239,233,251,.7), rgba(247,233,239,.78))" />
      <Chapter tall label="An apology" className="text-center">
        <Glow className="left-1/2 top-24 -translate-x-1/2" color="rgba(220,211,245,.8)" />
        <Floaters kind="sparkle" count={3} seed={21} calm />
        <div className="mx-auto flex max-w-lg flex-col items-center">
          <Character source={pose("wait", [1, 2], 3200)} width="min(44vw,10.5rem)" enter="up" motion="breathe" priority />
          <p className="hand mt-4 text-2xl text-plum/80">{to},</p>
          <h1 className="mt-1 font-heading text-[clamp(2.3rem,9vw,4.2rem)] leading-[1.06] text-plum"><Unveil text={x(c, "title", "I'm sorry")} /></h1>
          <p className="mt-5 max-w-md font-heading text-xl leading-relaxed text-charcoal/90">{x(c, "apology", "I hurt you, and I'm truly sorry. You deserve better than how I acted.")}</p>
        </div>
      </Chapter>

      {x(c, "explanation") && (
        <Chapter label="What happened" className="bg-white/40">
          <div className="mx-auto max-w-xl text-center">
            <p className="hand text-3xl text-plum">what I want you to know</p>
            <p className="mt-4 whitespace-pre-line font-heading text-xl leading-9 text-charcoal/90">{x(c, "explanation")}</p>
            <p className="mt-4 text-sm text-charcoal/75">This isn&apos;t an excuse. It&apos;s only so you can see what was in my head.</p>
          </div>
        </Chapter>
      )}

      <Chapter label="Flowers" className="text-center">
        <div className="mx-auto flex max-w-md flex-col items-center">
          <Character source={pose("bouquet", [3, 4, 5], 2600)} width="min(78vw,19rem)" enter="up" motion="breathe" />
          <p className="mt-7 font-heading text-2xl italic text-plum">{x(c, "offering", "These are just to say I'm thinking of you.")}</p>
          <p className="mt-2 text-sm text-charcoal/75">There&apos;s nothing you have to do with them.</p>
        </div>
      </Chapter>

      {photos.length > 0 && (
        <Chapter label="Memories" className="bg-white/40">
          <div className="mx-auto max-w-5xl text-center">
            <p className="hand text-3xl text-plum">some things I&apos;m grateful for</p>
            <h2 className="mb-9 font-heading text-[clamp(1.8rem,5vw,2.7rem)]">{x(c, "memoriesTitle", "Moments I never want to lose")}</h2>
            <PolaroidDeck photos={photos} dates={dates} />
          </div>
        </Chapter>
      )}

      <Chapter label="A letter">
        <StationeryLetter to={to} body={c.message} from={c.senderName ? `— ${c.senderName}` : undefined} />
        <p className="mx-auto mt-8 max-w-sm text-center font-heading text-lg italic text-plum">{x(c, "closing", "Take all the time you need. You don't owe me an answer.")}</p>
      </Chapter>
    </div>
  );
}
