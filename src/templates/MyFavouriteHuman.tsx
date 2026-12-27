"use client";

import { Backdrop } from "@/components/scene/Backdrop";
import { StationeryLetter } from "@/components/scene/Stationery";

import { useState } from "react";
import { Bubble, Floaters } from "@/components/character/Floaters";
import { Character, pose } from "@/components/character/Character";
import { MaskReveal, Unveil } from "@/components/scroll";
import { accentVars, x, type TemplateProps } from "./shared";
import { Chapter, Glow, TapHearts, lines, useStepper } from "./v3/kit";
import { usePhotos, SmartImg, isSample, Lightbox, useLightbox } from "./media";
import { ScrapbookViewer } from "@/components/experience/ScrapbookViewer";

/** My Favourite Human: a love-story told in page-turn wipes, with reasons to find, a bouquet surprise and a virtual hug. */
export function MyFavouriteHuman({ content: c }: TemplateProps) {
  const photos = usePhotos(c);
  const reasons = lines(x(c, "reasons"));
  const dates = lines(x(c, "photoDates"), 12);
  const hug = useStepper(9, 380, "hug", 5);
  const bq = useStepper(9, 420, "bouquet", 3);
  const [gave, setGave] = useState(false);
  const lb = useLightbox();
  const to = c.recipientName || "you";
  return (
    <div className="relative isolate min-h-[100dvh] text-ivory" style={{ ...accentVars(c.accent), background: "#3a1d33" }}>
      <Backdrop name="favourite" priority position="50% 50%" veil="linear-gradient(180deg, rgba(58,29,51,.78), rgba(74,36,64,.86))" />
      {/* 1. Entrance + greeting */}
      <Chapter tall label="Hello" className="text-center">
        <Floaters kind="heart" count={9} seed={3} />
        <Glow className="left-1/2 top-16 -translate-x-1/2" color="rgba(255,184,160,.35)" />
        <div className="mx-auto flex max-w-xl flex-col items-center">
          <Bubble side="left" className="mb-3 !bg-[#fff8f0]">{x(c, "greeting", "Hi, my favourite human!")}</Bubble>
          <Character source={pose("hug", [0, 1, 2], 1200)} width="min(82vw,26rem)" enter="pop" motion="breathe" priority />
          <h1 className="mt-5 font-heading text-[clamp(2.4rem,10vw,4.6rem)] leading-[1.03]"><Unveil text={x(c, "title", `This one is for ${to}`)} /></h1>
          <p className="hand mt-3 text-2xl text-[#ffb8a0]">{c.senderName ? `from ${c.senderName}` : "with love"}</p>
        </div>
      </Chapter>

      {/* 2. Photos, page-turn */}
      {photos.length > 0 && (
        <Chapter label="Our pages" className="bg-white/5">
          <div className="mx-auto max-w-md text-center">
            <p className="hand text-3xl text-[#ffb8a0]">chapter one</p>
            <h2 className="mb-6 font-heading text-3xl">{x(c, "galleryTitle", "How we got here")}</h2>
            <ScrapbookViewer defaultOpen dark title={x(c, "galleryTitle", "How we got here")} sizeClass="max-w-[22rem]" durationMs={820}
              pages={photos.map((p, k) => (
                <div key={p.id} className="flex h-full flex-col items-center justify-center text-midnight">
                  <button type="button" onClick={() => lb.open(k)} className="polaroid block w-[82%] bg-[#fffdf9] p-2 pb-10 text-left shadow-object" style={{ rotate: `${k % 2 ? 2 : -2}deg` }}>
                    <span className="sr-only">Open photo: </span>
                    <span className="relative block aspect-[4/5] overflow-hidden bg-blush"><SmartImg src={p.src!} alt="" slot={p} sizes="320px" />{isSample(p) && <span className="absolute right-1 top-1 rounded bg-white/80 px-1 text-[0.6rem]">Sample</span>}</span>
                    <span className="mt-2 flex items-baseline justify-between gap-2 text-plum"><span className="hand truncate text-lg leading-none">{p.caption}</span>{dates[k] && <span className="shrink-0 text-[0.62rem] uppercase tracking-[0.14em] text-charcoal/75">{dates[k]}</span>}</span>
                  </button>
                </div>
              ))} />
            <p className="mt-2 text-xs text-ivory/70">Tap a photo to see it bigger</p>
            <Lightbox photos={photos} index={lb.index} onClose={lb.close} onIndex={lb.set} />
          </div>
        </Chapter>
      )}

      {/* 3. Reasons */}
      {reasons.length > 0 && (
        <Chapter label="Reasons I love you">
          <div className="mx-auto max-w-3xl text-center">
            <p className="hand text-3xl text-[#ffb8a0]">chapter two</p>
            <h2 className="mb-8 font-heading text-[clamp(1.9rem,5vw,3rem)]">{x(c, "reasonsTitle", "Things I love about you")}</h2>
            <TapHearts items={reasons} tone="dark" noun="reason" />
          </div>
        </Chapter>
      )}

      {/* 4. Bouquet surprise */}
      <Chapter label="A surprise" className="text-center">
        <Floaters kind="petal" count={gave ? 10 : 0} seed={5} />
        <p className="hand text-3xl text-[#ffb8a0]">chapter three</p>
        <h2 className="font-heading text-[clamp(1.9rem,5vw,3rem)]">{gave ? "They're all yours" : "I brought you something"}</h2>
        <div className="mx-auto mt-4 flex max-w-md flex-col items-center">
          <Character source={pose("bouquet", [0, 1, 2, 3, 4, 5, 6, 7, 8])} step={gave ? bq.step : 0} width="min(80vw,24rem)" motion="breathe" />
          {!gave ? (
            <button type="button" className="btn btn-gold mt-5" onClick={() => { setGave(true); bq.play(); }}>Open the surprise</button>
          ) : (
            <p className="note-in mt-5 font-heading text-xl italic text-[#f6d9e3]" role="status">{x(c, "bouquetNote", "Flowers fade. This feeling won't.")}</p>
          )}
        </div>
      </Chapter>

      {/* 5. Virtual hug */}
      <Chapter label="A hug" className="text-center">
        <div className="mx-auto flex max-w-md flex-col items-center">
          <Character source={pose("hug", [0, 1, 2, 3, 4, 5, 6, 7, 8])} step={hug.step} width="min(82vw,25rem)" motion="breathe" />
          <h2 className="mt-4 font-heading text-3xl">{hug.done ? "Held. For as long as you like." : "Need a hug?"}</h2>
          <button type="button" onClick={hug.done ? hug.reset : hug.play} disabled={hug.running} className="btn btn-light mt-4">{hug.done ? "Hug again" : hug.running ? "Hugging…" : "Send a virtual hug"}</button>
        </div>
      </Chapter>

      {/* 6. Letter */}
      <Chapter label="A letter">
        <MaskReveal shape="wipe" own className="mx-auto max-w-xl"><StationeryLetter to={to} body={c.message} from={c.senderName ? `Yours, ${c.senderName}` : undefined} /></MaskReveal>
      </Chapter>
    </div>
  );
}
