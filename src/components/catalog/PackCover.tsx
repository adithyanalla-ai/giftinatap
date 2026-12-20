import type { TemplateMeta } from "@/lib/templates/types";
import { getTemplate } from "@/lib/templates/registry";
import type { PackMeta } from "@/lib/catalog/packs";
import { Thumb } from "./Thumb";

/**
 * Pack cover built from the three existing thumbnails (no new artwork, no extra downloads):
 * one dominant image with two overlapping companions, soft shadows and a satin ribbon band.
 */
export function PackCover({ pack, sizes = "(min-width:1024px) 420px, 92vw", priority = false }: { pack: PackMeta; sizes?: string; priority?: boolean }) {
  const [a, b, c] = pack.templateIds.map((id) => getTemplate(id)!) as [TemplateMeta, TemplateMeta, TemplateMeta];
  const frame = "overflow-hidden rounded-2xl border-[3px] border-white shadow-[0_14px_30px_-12px_rgba(60,20,50,0.55)]";
  const left = pack.composition === "hero-left";
  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[1.25rem] bg-[linear-gradient(135deg,#F6E3EC,#DCD3F5)]" data-testid="pack-cover" data-composition={pack.composition}>
      <div aria-hidden className="absolute inset-0 opacity-70" style={{ background: "radial-gradient(60% 70% at 30% 30%, rgba(255,255,255,0.8), transparent 70%)" }} />
      {/* satin ribbon sits behind the photographs so they rest on it */}
      <div aria-hidden className="absolute inset-x-0 bottom-[12%] h-[8%] -rotate-1 bg-[linear-gradient(90deg,#F4A98C,#FFC9B3_50%,#F4A98C)] shadow-[0_4px_10px_rgba(107,54,87,0.25)]" style={{ clipPath: "polygon(0 0,100% 6%,100% 94%,0 100%)" }} />
      {left ? (
        <>
          <div className={`absolute left-[4%] top-[8%] w-[64%] -rotate-2 ${frame}`}><Thumb template={a} sizes={sizes} priority={priority} alt="" /></div>
          <div className={`absolute right-[3%] top-[5%] w-[36%] rotate-3 ${frame}`}><Thumb template={b} sizes="(min-width:1024px) 160px, 36vw" alt="" /></div>
          <div className={`absolute bottom-[8%] right-[6%] w-[38%] -rotate-2 ${frame}`}><Thumb template={c} sizes="(min-width:1024px) 160px, 36vw" alt="" /></div>
        </>
      ) : (
        <>
          <div className={`absolute left-[2%] top-[22%] w-[42%] -rotate-6 ${frame}`}><Thumb template={b} sizes="(min-width:1024px) 170px, 40vw" alt="" /></div>
          <div className={`absolute right-[2%] top-[22%] w-[42%] rotate-6 ${frame}`}><Thumb template={c} sizes="(min-width:1024px) 170px, 40vw" alt="" /></div>
          <div className={`absolute left-1/2 top-[9%] w-[66%] -translate-x-1/2 ${frame}`}><Thumb template={a} sizes={sizes} priority={priority} alt="" /></div>
        </>
      )}
    </div>
  );
}
