import { V5 } from "@/lib/v5";

/**
 * Premium handwritten-letter stationery (Asset 98). The artwork is used as a top and a bottom half so a long message can
 * grow the page without stretching or distorting it. Text is padded in from the corner sprigs and always wraps.
 */
export function StationeryLetter({ to, body, from, className = "", closing = "" }: { to?: string; body: string; from?: string; className?: string; closing?: string }) {
  const sheet = `${V5}/stationery-720.webp`;
  return (
    <article className={`relative mx-auto w-full max-w-[34rem] overflow-hidden rounded-[0.7rem] bg-[#fcf2e4] text-[#3d2a36] shadow-object ${className}`} style={{ aspectRatio: "1086 / 1448" }}>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-1/2 overflow-hidden">{/* eslint-disable-next-line @next/next/no-img-element */}
<img src={sheet} alt="" className="block w-full" width={720} height={960} loading="lazy" decoding="async" draggable={false} /></div>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 overflow-hidden">{/* eslint-disable-next-line @next/next/no-img-element */}
<img src={sheet} alt="" className="absolute bottom-0 block w-full" width={720} height={960} loading="lazy" decoding="async" draggable={false} /></div>
      <div className="relative flex min-h-full flex-col px-[11%] pb-[15%] pt-[15%]">
        {to && <p className="hand break-words text-[clamp(1.7rem,6.5vw,2.3rem)] leading-tight text-[#6b3657]">Dear {to},</p>}
        <p className="hand mt-3 whitespace-pre-line break-words text-[clamp(1.2rem,4.6vw,1.6rem)] leading-[1.35]">{body}</p>
        {closing && <p className="mt-4 font-heading text-lg italic">{closing}</p>}
        {from && <p className="hand mt-auto break-words pt-5 text-right text-[clamp(1.7rem,6.5vw,2.3rem)] leading-tight text-[#6b3657]">{from}</p>}
      </div>
    </article>
  );
}
