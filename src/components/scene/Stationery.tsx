import { V5 } from "@/lib/v5";

/**
 * Handwritten-letter stationery (Asset 98), content-driven.
 * The art is used as a top and a bottom edge (each 3:2 of the sheet width, anchored to the top/bottom), so the sheet can be as tall as its text needs and the art never stretches.
 * A grid sizer gives short letters a portrait minimum (4:5) while long names, long messages and non-Latin scripts simply grow the page: nothing is clipped, nothing has a fixed height.
 */
export function StationeryLetter({ to, body, from, className = "", closing = "" }: { to?: string; body: string; from?: string; className?: string; closing?: string }) {
  const sheet = `${V5}/stationery-720.webp`;
  return (
    <article className={`relative mx-auto w-full max-w-[34rem] rounded-[0.7rem] bg-[#fcf2e4] text-[#3d2a36] shadow-object ${className}`} style={{ display: "grid" }}>
      <div aria-hidden className="pointer-events-none" style={{ gridArea: "1 / 1", aspectRatio: "1 / 1.08" }} />
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[0.7rem]">
        <div className="absolute inset-x-0 top-0 overflow-hidden" style={{ aspectRatio: "3 / 2" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={sheet} alt="" className="block w-full" width={720} height={960} loading="lazy" decoding="async" draggable={false} />
        </div>
        <div className="absolute inset-x-0 bottom-0 overflow-hidden" style={{ aspectRatio: "3 / 2" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={sheet} alt="" className="absolute bottom-0 block w-full" width={720} height={960} loading="lazy" decoding="async" draggable={false} />
        </div>
      </div>
      <div className="relative flex flex-col px-[11%] pb-[13%] pt-[13%]" style={{ gridArea: "1 / 1", overflowWrap: "anywhere" }}>
        {to && <p className="hand text-[clamp(1.6rem,6.2vw,2.2rem)] leading-tight text-[#6b3657]">Dear {to},</p>}
        <p className="hand mt-3 whitespace-pre-line text-[clamp(1.15rem,4.4vw,1.5rem)] leading-[1.4]">{body}</p>
        {closing && <p className="mt-4 font-heading text-lg italic">{closing}</p>}
        {from && <p className="hand mt-6 pb-2 text-right text-[clamp(1.6rem,6.2vw,2.2rem)] leading-[1.25] text-[#6b3657]">{from}</p>}
      </div>
    </article>
  );
}
