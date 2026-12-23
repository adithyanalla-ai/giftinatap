"use client";

import { sfx } from "@/lib/sound";
import { useState } from "react";
import { Bubble, Floaters } from "@/components/character/Floaters";
import { Character, pose } from "@/components/character/Character";
import { CandleWish } from "@/components/experience/CandleWish";
import { Sprite } from "@/components/ui/Art";
import { Env } from "@/components/scene/Env";
import { StationeryLetter } from "@/components/scene/Stationery";
import { usePrefersReducedMotion } from "@/components/ui/hooks";
import { v5 } from "@/lib/v5";
import { Unveil } from "@/components/scroll";
import { Confetti, accentVars, x, type TemplateProps } from "./shared";
import { Chapter, PolaroidDeck, TapHearts, lines } from "./v3/kit";
import { usePhotos } from "./media";

/** Little Birthday Surprise: a cheerful, sunny sibling to Birthday Wonderland, built around three small gifts, wishes and a candle. */
export function LittleBirthdaySurprise({ content: c }: TemplateProps) {
  const photos = usePhotos(c);
  const wishes = lines(x(c, "wishes"), 12);
  const gifts = [1, 2, 3].map((n) => ({ title: x(c, `gift${n}Title`), body: x(c, `gift${n}`) })).filter((g) => g.body);
  const dates = lines(x(c, "photoDates"), 12);
  const [opened, setOpened] = useState<Set<number>>(new Set());
  const [burst, setBurst] = useState(0);
  const [out, setOut] = useState(false);
  const reduced = usePrefersReducedMotion();
  const [curtains, setCurtains] = useState<"closed" | "opening" | "open">("closed");
  const drawCurtains = () => { if (curtains !== "closed") return; sfx("curtain"); window.setTimeout(() => sfx("chime"), 1700); setCurtains(reduced ? "open" : "opening"); if (!reduced) window.setTimeout(() => { setCurtains("open"); setBurst((b) => b + 1); }, 2100); else setBurst((b) => b + 1); };
  const to = c.recipientName || "you";
  const age = x(c, "age");
  const openGift = (i: number) => { sfx("giftOpen"); setOpened((s) => new Set(s).add(i)); setBurst((b) => b + 1); };
  return (
    <div className="relative isolate min-h-[100dvh] text-midnight" style={{ ...accentVars(c.accent), background: "#fbe9dc" }}>
      <Confetti burst={burst} />
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10">
        <Env name="little-birthday" priority position="50% 55%" className="!-z-0" />
        <div className="absolute inset-0 bg-[#fff4e8]/35" />
      </div>
      <div className="relative">
      <Chapter tall label="Surprise" className="text-center">
        <Floaters kind="sparkle" count={9} seed={41} />
        <div className="mx-auto flex max-w-xl flex-col items-center">
          <Bubble side="right" className="mb-3">Surprise!</Bubble>
          <Character source={pose("gifts", [2, 3, 4, 6], 1100)} width="min(82vw,26rem)" enter="pop" motion="hop" priority />
          <h1 className="mt-4 font-heading text-[clamp(2.4rem,10vw,4.6rem)] leading-[1.03] text-plum"><Unveil text={x(c, "title", `Happy birthday, ${to}!`)} /></h1>
          <p className="hand mt-2 text-2xl text-charcoal/80">{age ? `${age} looks amazing on you` : x(c, "greeting", "Today is all yours.")}</p>
        </div>
        {/* Stage curtains (Assets 97A/B, matched in width): they part to reveal the surprise */}
        {curtains !== "open" && (
          <div aria-hidden className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
            {(["left", "right"] as const).map((side) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={side} src={v5(`curtain-${side}`)} alt="" width={540} height={1426} draggable={false} className="absolute top-0 h-full w-1/2 object-cover" style={{ [side]: 0, transformOrigin: side === "left" ? "0 50%" : "100% 50%", transform: curtains === "opening" ? `translate3d(${side === "left" ? "-96%" : "96%"},0,0) scaleX(.55)` : "none", transition: reduced ? "none" : "transform 1.9s cubic-bezier(.55,.05,.25,1)", objectPosition: side === "left" ? "100% 50%" : "0% 50%" }} />
            ))}
          </div>
        )}
        {curtains === "closed" && (
          <div className="absolute inset-x-0 bottom-[14%] z-30 flex justify-center">
            <button type="button" data-intro-gate onClick={drawCurtains} className="btn btn-gold">Draw the curtains</button>
          </div>
        )}
      </Chapter>

      {gifts.length > 0 && (
        <Chapter label="Little gifts" className="text-center">
          <p className="hand text-3xl text-plum">pick a gift</p>
          <h2 className="mb-7 font-heading text-[clamp(1.8rem,5vw,2.8rem)]">{x(c, "giftsTitle", "Three small surprises")}</h2>
          <ul className="mx-auto grid max-w-3xl gap-3 sm:grid-cols-3" role="list">
            {gifts.map((g, i) => {
              const on = opened.has(i);
              return (
                <li key={i}>
                  <button type="button" onClick={() => openGift(i)} aria-expanded={on} className={`flex min-h-[10rem] w-full flex-col items-center justify-center gap-2 rounded-3xl px-4 py-5 transition-all duration-500 ${on ? "bg-white shadow-object" : "bg-white/60 ring-1 ring-plum/20 hover:-translate-y-1"}`}>
                    {!on && <Sprite name="el-mini-gift" sizes="72px" className="h-auto w-16 heart-idle" />}
                    <span className="font-heading text-lg text-plum">{on ? (g.title || `Gift ${i + 1}`) : `Gift ${i + 1}`}</span>
                    {on ? <span className="note-in text-base text-charcoal/90">{g.body}</span> : <span className="text-xs text-charcoal/75">Tap to open</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </Chapter>
      )}

      {wishes.length > 0 && (
        <Chapter label="Wishes" className="bg-white/30 text-center">
          <p className="hand text-3xl text-plum">wishes for you</p>
          <h2 className="mb-7 font-heading text-[clamp(1.8rem,5vw,2.8rem)]">{x(c, "wishesTitle", "Collect them all")}</h2>
          <TapHearts items={wishes} noun="wish" glyph="★" />
        </Chapter>
      )}

      {photos.length > 0 && (
        <Chapter label="Gallery">
          <div className="mx-auto max-w-5xl text-center">
            <p className="hand text-3xl text-plum">the year in pictures</p>
            <h2 className="mb-9 font-heading text-[clamp(1.8rem,5vw,2.7rem)]">{x(c, "galleryTitle", "Good times, caught on camera")}</h2>
            <PolaroidDeck photos={photos} dates={dates} />
          </div>
        </Chapter>
      )}

      <Chapter label="Make a wish" className={`text-center transition-colors duration-1000 ${out ? "bg-[#241d35]/85 text-ivory" : ""}`}>
        <p className="hand text-3xl" style={{ color: out ? "#e2bc76" : undefined }}>make a wish</p>
        <h2 className="mb-5 font-heading text-[clamp(1.8rem,5vw,2.7rem)]">{out ? "Wish made" : "Blow out the candles"}</h2>
        <CandleWish dark={out} onChange={(p) => { setOut(p === "out"); if (p === "out") setBurst((b) => b + 1); }} message={x(c, "wishMade", "Wish made. May every part of it come true.")} />
      </Chapter>

      <Chapter label="A letter"><StationeryLetter to={to} body={c.message} from={c.senderName ? `With love, ${c.senderName}` : undefined} /></Chapter>
      </div>
    </div>
  );
}
