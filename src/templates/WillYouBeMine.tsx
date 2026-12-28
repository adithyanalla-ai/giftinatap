"use client";

import { Backdrop } from "@/components/scene/Backdrop";
import { StationeryLetter } from "@/components/scene/Stationery";

import { sfx } from "@/lib/sound";
import { useState } from "react";
import { Bubble, Floaters } from "@/components/character/Floaters";
import { Character, Portrait, pose } from "@/components/character/Character";
import { Depth, Unveil } from "@/components/scroll";
import { Confetti, accentVars, x, type TemplateProps } from "./shared";
import { Chapter, Glow, PolaroidDeck, lines } from "./v3/kit";
import { usePhotos } from "./media";

type Answer = "none" | "yes" | "notyet";

/**
 * Will You Be Mine?  Six scenes: peek + sealed letter, bouquet, polaroids, flying kiss, the question, the response + letter.
 * The answer is held in this page only. Nothing is sent anywhere, and the buttons never move.
 */
export function WillYouBeMine({ content: c }: TemplateProps) {
  const [opened, setOpened] = useState(false);
  const [answer, setAnswer] = useState<Answer>("none");
  const [burst, setBurst] = useState(0);
  const photos = usePhotos(c);
  const dates = lines(x(c, "photoDates"), 12);
  const to = c.recipientName || "you";
  const question = x(c, "question", "Will you be mine?");
  const yes = () => { sfx("yes"); setAnswer("yes"); setBurst((b) => b + 1); };

  return (
    <div className="relative isolate min-h-[100dvh] text-midnight" style={{ ...accentVars(c.accent), background: "#f9e1ea" }}>
      <Backdrop name="proposal" priority position="50% 55%" veil="linear-gradient(180deg, rgba(255,243,234,.45), rgba(249,225,234,.55))" />
      <Confetti burst={burst} />

      {/* 1. The panda peeks in, a sealed letter waits */}
      <Chapter tall label="A letter is waiting" className="bar-safe text-center">
        <Floaters kind="sparkle" count={6} seed={2} />
        <Glow className="left-1/2 top-10 -translate-x-1/2" />
        <div className="relative mx-auto flex max-w-md flex-col items-center">
          <Character source={pose("peek", opened ? [2, 3] : [0, 1], 1400)} width="min(46vw,11rem)" enter="up" motion="sway" priority />
          <p className="hand mt-2 text-2xl text-plum/85">psst… {to}</p>
          <div className={`relative mt-3 w-full max-w-xs transition-all duration-700 ${opened ? "opacity-90" : ""}`}>
            <div className="rounded-[1.2rem] border border-gold/60 bg-[#fffaf4] px-6 pb-7 pt-8 shadow-object">
              <p className="text-[0.68rem] font-medium uppercase tracking-[0.28em] text-plum">For</p>
              <h1 className="font-heading text-4xl text-plum">{c.recipientName || "Someone special"}</h1>
              <p className="hand mt-1 text-xl text-charcoal/80">{x(c, "greeting", "I made you something.")}</p>
              <span aria-hidden className="mx-auto mt-4 grid h-12 w-12 place-items-center rounded-full bg-[#b94a6b] text-xl text-white shadow-md">♥</span>
            </div>
          </div>
          {!opened ? (
            <button type="button" data-intro-gate onClick={() => { sfx("envelope"); setOpened(true); }} className="btn btn-gold mt-6" aria-label={`Tap to open the letter for ${to}`}>Tap to open</button>
          ) : (
            <p className="note-in mt-6 text-sm text-charcoal/80" role="status">Scroll down. It is only just beginning.</p>
          )}
        </div>
      </Chapter>

      {opened && (
        <>
          {/* 2. Bouquet */}
          <Chapter label="A bouquet for you" className="text-center">
            <Floaters kind="petal" count={9} seed={4} />
            <div className="mx-auto max-w-4xl items-center gap-8 md:grid md:grid-cols-2">
              <Depth depth={-24} className="mx-auto w-fit">
                <Character source={pose("bouquet", [3, 4, 5, 6, 7], 900)} width="min(80vw,26rem)" enter="left" motion="breathe" />
              </Depth>
              <div className="mt-6 md:mt-0 md:text-left">
                <p className="hand text-3xl text-plum">first, these</p>
                <h2 className="font-heading text-[clamp(2rem,6vw,3.2rem)] leading-tight"><Unveil text={x(c, "bouquetTitle", "Flowers, because words weren't enough")} /></h2>
                <p className="mt-4 whitespace-pre-line font-heading text-xl leading-relaxed text-charcoal/90">{c.message}</p>
              </div>
            </div>
          </Chapter>

          {/* 3. Polaroids */}
          {photos.length > 0 && (
            <Chapter label="Our moments" className="bg-white/35">
              <div className="mx-auto max-w-5xl text-center">
                <p className="hand text-3xl text-plum">remember when</p>
                <h2 className="mb-10 font-heading text-[clamp(1.8rem,5vw,2.8rem)]"><Unveil text={x(c, "galleryTitle", "Little pieces of us")} /></h2>
                <PolaroidDeck photos={photos} dates={dates} />
              </div>
            </Chapter>
          )}

          {/* 4. Flying kiss */}
          <Chapter label="A flying kiss" className="text-center">
            <Floaters kind="heart" count={10} seed={7} />
            <div className="mx-auto flex max-w-3xl flex-col items-center">
              <Bubble side="left" className="mb-3 self-start sm:ml-12">{x(c, "kissLine", "This one is for you.")}</Bubble>
              <Character source={pose("kiss", [0, 1, 2, 3, 3, 4, 5], 700)} width="min(84vw,26rem)" motion="bob" enter="pop" />
              <p className="mt-5 max-w-md font-heading text-xl italic leading-relaxed text-plum">{x(c, "kissMessage", "Every day with you feels a little more like home.")}</p>
            </div>
          </Chapter>

          {/* 5. The big question */}
          <Chapter tall label="The question" className="text-center">
            <Glow className="left-1/2 top-1/3 -translate-x-1/2" color="rgba(246,217,227,.9)" />
            {answer === "none" ? (
              <div className="mx-auto flex max-w-xl flex-col items-center">
                <Character source={pose("wait", [0, 1, 3, 4], 1300)} width="min(40vw,10rem)" motion="hop" enter="up" />
                <h2 className="mt-5 font-heading text-[clamp(2.2rem,9vw,4.2rem)] leading-[1.05] text-plum">{question}</h2>
                <p className="mt-3 text-charcoal/75">{x(c, "questionHint", "Take all the time you need.")}</p>
                <div className="mt-8 flex w-full max-w-sm flex-col gap-3 sm:flex-row">
                  <button type="button" onClick={yes} className="btn btn-gold min-h-12 flex-1">Yes</button>
                  <button type="button" onClick={() => setAnswer("notyet")} className="btn btn-ghost min-h-12 flex-1">Not yet</button>
                </div>
                <p className="mt-4 text-xs text-charcoal/75">Your answer stays on this screen. Nothing is sent.</p>
              </div>
            ) : (
              <div className="mx-auto flex max-w-xl flex-col items-center" role="status" aria-live="polite">
                <Floaters kind="heart" count={answer === "yes" ? 14 : 4} seed={9} calm={answer === "notyet"} />
                <Character source={pose("hug", answer === "yes" ? [3, 4, 5, 6, 7, 8] : [3, 4, 5], 1000)} width="min(86vw,24rem)" motion="breathe" enter="pop" />
                {answer === "yes" ? (
                  <>
                    <h2 className="mt-4 font-heading text-[clamp(2.2rem,9vw,4rem)] leading-tight text-plum">{x(c, "yesTitle", "You said yes!")}</h2>
                    <p className="mt-3 max-w-md font-heading text-xl text-charcoal/90">{x(c, "yesMessage", "Best moment of my year. I'm so glad it's you.")}</p>
                  </>
                ) : (
                  <>
                    <h2 className="mt-4 font-heading text-[clamp(2rem,8vw,3.4rem)] leading-tight text-plum">{x(c, "notYetTitle", "That's okay.")}</h2>
                    <p className="mt-3 max-w-md font-heading text-xl text-charcoal/90">{x(c, "notYetMessage", "Thank you for being honest with me. Whatever you decide, you matter to me, and there is no hurry.")}</p>
                    <button type="button" onClick={() => setAnswer("none")} className="btn btn-ghost mt-5 !min-h-11 !px-5 text-sm">Go back to the question</button>
                  </>
                )}
              </div>
            )}
          </Chapter>

          {/* 6. Closing letter */}
          {answer !== "none" && (
            <Chapter label="A closing letter">
              <StationeryLetter to={to} body={x(c, "finalLetter", "Whatever happens next, thank you for reading this far. It meant a great deal to me to make this for you.")} from={c.senderName ? `— ${c.senderName}` : undefined} />
              <div className="mt-8 flex justify-center"><Portrait who="bear" width="5.5rem" motion="bob" /><Portrait who="panda" width="5.5rem" motion="bob" className="-ml-2" /></div>
            </Chapter>
          )}
        </>
      )}
    </div>
  );
}
