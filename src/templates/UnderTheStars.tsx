"use client";

import Image from "next/image";
import { sfx } from "@/lib/sound";
import { useEffect, useRef, useState } from "react";
import { Art } from "@/components/ui/Art";
import { Reveal } from "@/components/ui/Reveal";
import { parseDate } from "@/lib/format";
import { usePrefersReducedMotion } from "@/components/ui/hooks";
import { useScene } from "@/components/experience/useScene";
import { Confetti, x, type TemplateProps } from "./shared";
import { ScrollScene, Unveil } from "@/components/scroll";
import { Lightbox, SampleTag, SmartImg, isSample, useLightbox, usePhotos } from "./media";

type L = "idle" | "lit" | "released";
const STARS = Array.from({ length: 28 }, (_, i) => ({ l: (i * 37) % 100, t: (i * 53) % 62, d: `${(i % 7) * 0.6}s`, s: 2 + (i % 3) }));

export function UnderTheStars({ content: c }: TemplateProps) {
  const reduced = usePrefersReducedMotion();
  const scene = useScene({ anticipate: 120, opening: 1400, reduced });
  const started = scene.phase === "opening" || scene.phase === "revealed";
  const [state, setState] = useState<L[]>(["idle", "idle", "idle"]);
  const [order, setOrder] = useState<number[]>([]); // lantern indexes in release order; messages stay readable
  const [final, setFinal] = useState(0);
  const [days, setDays] = useState<number | null>(null);
  const timers = useRef<number[]>([]);
  const lb = useLightbox();
  const photos = usePhotos(c);
  const lanterns = [x(c, "lantern1", "Thinking of you."), x(c, "lantern2", "You make every day brighter."), x(c, "lantern3", "Always you.")];
  const memories = [x(c, "memory1"), x(c, "memory2"), x(c, "memory3")].filter(Boolean);
  const allReleased = state.every((s) => s === "released");
  const litCount = state.filter((v) => v !== "idle").length;
  const nextIdx = state.findIndex((v) => v === "idle");

  useEffect(() => {
    const d = parseDate(c.eventDate);
    setDays(d ? Math.max(0, Math.floor((Date.now() - d.getTime()) / 86400000)) : null);
  }, [c.eventDate]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const release = (i: number) => {
    if (state[i] !== "idle") return;
    sfx("lantern");
    setState((s) => s.map((v, k) => (k === i ? "lit" : v)));
    setOrder((o) => (o.includes(i) ? o : [...o, i]));
    timers.current.push(window.setTimeout(() => setState((s) => s.map((v, k) => (k === i ? "released" : v))), reduced ? 100 : 1100));
  };
  const reset = () => { timers.current.forEach(clearTimeout); setState(["idle", "idle", "idle"]); setOrder([]); setFinal(0); };

  return (
    <div className="on-dark min-h-[100dvh] bg-midnight text-ivory">
      <Confetti burst={final} />

      {/* Persistent night environment: one continuous artwork behind every section, no rectangular edges */}
      <div aria-hidden className="pointer-events-none sticky top-0 z-0 -mb-[100svh] h-[100svh] w-full overflow-hidden">
        {/* distant glow of drifting lanterns: stays in the sky even after every lantern has been released */}
        {[[12, 20, 22], [78, 12, 16], [62, 44, 12], [30, 62, 14], [90, 58, 10]].map(([l, t, w], i) => (
          <span key={i} className="float absolute z-[1] block opacity-60" style={{ left: `${l}%`, top: `${t}%`, width: `${w}vmin`, maxWidth: 120, ["--amp" as string]: "10px", ["--dur" as string]: `${12 + i * 2}s`, ["--delay" as string]: `${-i * 3}s` }}>
            <Art asset="lantern" alt="" sizes="120px" className="h-auto w-full" style={{ filter: "brightness(.85) drop-shadow(0 0 18px rgba(255,200,120,.7))" }} />
          </span>
        ))}
        <Image src="/assets/v25/panorama-romantic.webp" alt="" fill priority sizes="100vw" className="object-cover [object-position:80%_50%] sm:[object-position:60%_50%] lg:[object-position:50%_50%]" style={{ opacity: 0.9, transform: `scale(${started ? 1.06 : 1})`, transition: reduced ? undefined : "transform 3.2s cubic-bezier(.22,.8,.28,1)" }} />
        <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(36,29,53,0.35), rgba(36,29,53,0.75))", opacity: started ? 1 : 0.35, transition: reduced ? undefined : "opacity 1.6s ease" }} />
        <div className="absolute inset-0" style={{ background: "radial-gradient(60% 50% at 50% 70%, rgba(255,196,120,0.4), transparent 70%)", opacity: Math.min(1, litCount * 0.4), transition: reduced ? undefined : "opacity 1.4s ease" }} />
      </div>

      {/* 1. Moonlit opening */}
      <section className="relative z-10 flex min-h-[100svh] flex-col items-center justify-center overflow-hidden px-6 text-center">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          {STARS.map((s, i) => <span key={i} className="twinkle absolute rounded-full bg-ivory" style={{ left: `${s.l}%`, top: `${s.t}%`, width: s.s, height: s.s, ["--delay" as string]: s.d }} />)}
        </div>
        <div className="relative">
          <p className="hand text-3xl text-[#e2bc76]">for {c.recipientName || "you"}</p>
          <h1 className="mt-3 text-[clamp(2.6rem,11vw,5.5rem)] font-medium leading-[1.02]">Under the <em className="italic text-[#e2bc76]">stars</em></h1>
          {!started ? <button type="button" data-intro-gate onClick={scene.start} className="btn btn-gold mt-10">Begin</button> : <p className="mt-8 text-sm text-ivory/80 hint-bob">Scroll down gently</p>}
        </div>
      </section>

      {started && (
        <div className="relative z-10">
          {/* 2. Lantern release */}
          <section className="relative overflow-hidden px-6 pb-8 pt-20 text-center">
            <h2 className="text-3xl font-medium sm:text-4xl">Release a lantern</h2>
            <p className="mt-2 text-sm text-ivory/70">Each one carries something I wanted to tell you.</p>
            <div className="relative mx-auto mt-24 flex h-48 max-w-md justify-around">
              {lanterns.map((_, i) => (
                <div key={i} className="relative w-[27%]">
                  {state[i] !== "released" ? (
                    <button type="button" disabled={state[i] !== "idle" || i !== nextIdx} onClick={() => release(i)} aria-label={i === nextIdx || state[i] !== "idle" ? `Release lantern ${i + 1}` : `Lantern ${i + 1}, available after the previous one is released`} className="float block w-full disabled:cursor-default" style={{ ["--delay" as string]: `${-i * 2}s`, ["--amp" as string]: "10px", animation: state[i] === "lit" && !reduced ? "lantern-rise 1.6s ease-in forwards" : undefined, ["--ly" as string]: "-120px" }}>
                      <span className="block transition-[filter,transform] duration-1000" style={{ filter: state[i] === "lit" ? "brightness(1.3) drop-shadow(0 0 26px rgba(255,200,120,.95))" : i === nextIdx ? "brightness(1) drop-shadow(0 0 18px rgba(255,200,120,.55))" : "brightness(.4)" }}>
                        <Art asset="lantern" alt="" sizes="140px" className="h-auto w-full" />
                      </span>
                    </button>
                  ) : (
                    <>
                      {/* rises away with a trail of light, then leaves a faint glow */}
                      <span aria-hidden className="absolute left-1/2 top-0 block w-[64%]" style={{ transform: "translateX(-50%)", animation: reduced ? undefined : "lantern-rise 5.5s ease-out forwards", ["--lx" as string]: `${(i - 1) * 24}px`, ["--ly" as string]: "-420px", opacity: reduced ? 0 : undefined }}>
                        <span aria-hidden className="absolute left-1/2 top-full h-28 w-[3px] -translate-x-1/2 rounded-full" style={{ background: "linear-gradient(180deg, rgba(255,200,120,.8), rgba(255,200,120,0))" }} />
                        <Art asset="lantern" alt="" sizes="100px" className="h-auto w-full" style={{ filter: "brightness(1.3) drop-shadow(0 0 22px rgba(255,200,120,.95))" }} />
                      </span>
                      <span aria-hidden className="absolute left-1/2 top-[30%] h-3 w-3 -translate-x-1/2 rounded-full bg-[#ffd58a] twinkle" style={{ boxShadow: "0 0 16px 6px rgba(255,200,120,.7)" }} />
                    </>
                  )}
                </div>
              ))}
            </div>
            <p className="mt-6 text-sm text-ivory/60" aria-hidden={order.length > 0}>{order.length === 0 ? "Tap the glowing lantern to light it" : ""}</p>
            {/* messages stay readable and accessible after release */}
            <ol className="mx-auto mt-4 max-w-md space-y-3 text-left" aria-label="Messages from the lanterns" aria-live="polite">
              {order.map((i, k) => (
                <li key={i} className="note-in rounded-2xl border border-[#e2bc76]/35 bg-white/5 px-5 py-4 font-heading text-xl italic"><span className="mr-2 text-sm not-italic text-[#e2bc76]">{k + 1}</span>{lanterns[i]}</li>
              ))}
            </ol>
          </section>

          {/* 3. Constellation finale after all lanterns are released */}
          {allReleased && (
            <section className="px-6 py-14 text-center" key={final}>
              <svg viewBox="0 0 300 140" className="mx-auto w-full max-w-sm" role="img" aria-label="A small constellation forms in the sky">
                <polyline points="30,100 95,40 160,85 225,30 270,90" fill="none" stroke="#e2bc76" strokeOpacity="0.7" strokeWidth="1.2" strokeDasharray="400" strokeDashoffset={reduced ? 0 : 400} style={reduced ? undefined : { animation: "dash-draw 3.2s ease-out forwards" }} />
                {[[30, 100], [95, 40], [160, 85], [225, 30], [270, 90]].map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r="3.4" fill="#fff6e0" className="twinkle" style={{ ["--delay" as string]: `${i * 0.5}s`, filter: "drop-shadow(0 0 6px rgba(255,214,150,.9))" }} />)}
              </svg>
              <p className="note-in mt-4 font-heading text-2xl italic text-[#e2bc76]">Every lantern became a star.</p>
              <button type="button" onClick={reset} className="btn btn-light mt-5 !min-h-11 !px-5 !py-2 text-sm">Release them again</button>
            </section>
          )}

          {days !== null && (
            <Reveal as="section" className="px-6 py-10 text-center">
              <p className="font-heading text-6xl text-[#e2bc76]">{days.toLocaleString("en-IN")}</p>
              <p className="mt-1 text-sm uppercase tracking-[0.25em] text-ivory/70">days since we began</p>
            </Reveal>
          )}

          {/* 4. Our story: framed photographs, alternating, each with its caption */}
          {(photos.length > 0 || memories.length > 0) && (
            <section className="px-5 py-14 sm:px-8 lg:py-24">
              <div className="mx-auto max-w-[1100px]">
                <Reveal className="text-center">
                  <p className="hand text-3xl text-[#e2bc76]">our story</p>
                  <h2 className="mt-1 text-[clamp(2rem,4.5vw,3.4rem)] font-medium">Moments I <em className="italic text-[#e2bc76]">keep</em></h2>
                </Reveal>
                {photos.length > 0 && (
                  <ol className="mt-12 space-y-14 lg:space-y-24">
                    {photos.map((p, i) => (
                      <li key={p.id}>
                        <ScrollScene className={`grid items-center gap-6 lg:grid-cols-2 lg:gap-14 ${i % 2 ? "lg:[&>*:first-child]:order-2" : ""}`}>
                          <button type="button" onClick={() => lb.open(i)} className="group relative mx-auto block w-full max-w-md" style={{ transform: reduced ? undefined : `rotate(${i % 2 ? 1.4 : -1.4}deg)` }}><span className="sr-only">Open photo: </span>
                            <span className="block rounded-[0.35rem] bg-[#fff6e8] p-3 pb-12 shadow-object">
                              <span className={`mask-up relative block overflow-hidden rounded-sm ${p.id === "p4" ? "aspect-[4/3]" : "aspect-[4/5]"}`}>
                                <SmartImg src={p.src!} alt="" slot={p} sizes="(min-width:1024px) 440px, 90vw" className="transition-transform duration-700 group-hover:scale-[1.04]" />
                                {isSample(p) && <SampleTag className="left-2 top-2" />}
                              </span>
                            </span>
                            <span className="hand absolute inset-x-0 bottom-3 text-center text-2xl text-plum">{p.caption}</span>
                          </button>
                          <div className="text-center lg:text-left">
                            <p className="font-heading text-5xl text-[#e2bc76]/80">{String(i + 1).padStart(2, "0")}</p>
                            <p className="mt-2 font-heading text-2xl italic sm:text-3xl"><Unveil text={p.caption || ""} /></p>
                            {memories[i] && <p className="mx-auto mt-3 max-w-sm text-ivory/80 lg:mx-0">{memories[i]}</p>}
                          </div>
                        </ScrollScene>
                      </li>
                    ))}
                  </ol>
                )}
                {photos.length === 0 && (
                  <ul className="mx-auto mt-8 max-w-md space-y-3">
                    {memories.map((m, i) => <li key={i} className="flex gap-4 rounded-2xl border border-white/15 px-5 py-4"><span className="font-heading text-[#e2bc76]">{String(i + 1).padStart(2, "0")}</span><span>{m}</span></li>)}
                  </ul>
                )}
                {photos.length > 0 && memories.length > photos.length && (
                  <ul className="mx-auto mt-12 max-w-md space-y-3">
                    {memories.slice(photos.length).map((m, i) => <li key={i} className="flex gap-4 rounded-2xl border border-white/15 px-5 py-4"><span className="font-heading text-[#e2bc76]">{String(photos.length + i + 1).padStart(2, "0")}</span><span>{m}</span></li>)}
                  </ul>
                )}
              </div>
              <Lightbox photos={photos} index={lb.index} onClose={lb.close} onIndex={lb.set} />
            </section>
          )}

          {/* 5. Letter */}
          <Reveal as="section" className="px-6 py-16">
            <div className="mx-auto max-w-lg rounded-md bg-[#fff6e8] p-8 text-midnight shadow-object" style={{ backgroundImage: "url(/assets/paper-texture-640.webp)", backgroundSize: "cover" }}>
              <p className="hand text-3xl text-plum">Dear {c.recipientName},</p>
              <p className="mt-4 whitespace-pre-line font-heading text-lg leading-relaxed">{c.message}</p>
              <p className="hand mt-6 text-3xl text-plum">Yours, {c.senderName}</p>
            </div>
          </Reveal>

          {/* 6. Final surprise */}
          <section className="px-6 py-20 text-center">
            <button type="button" onClick={() => setFinal((n) => n + 1)} className="btn btn-gold">One more surprise</button>
            {final > 0 && <p className="note-in mx-auto mt-8 max-w-md font-heading text-3xl italic text-[#e2bc76]" role="status">{x(c, "finalLine", "Forever starts tonight.")}</p>}
          </section>
        </div>
      )}
    </div>
  );
}
