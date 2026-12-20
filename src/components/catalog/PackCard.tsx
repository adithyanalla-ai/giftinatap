import Link from "next/link";
import { formatInr } from "@/lib/pricing";
import { getTemplate } from "@/lib/templates/registry";
import { packSavingsPaise, packSavingsPercent, packValuePaise, type PackMeta } from "@/lib/catalog/packs";
import { PackCover } from "./PackCover";

export function PackCard({ pack }: { pack: PackMeta }) {
  const value = packValuePaise(pack), saving = packSavingsPaise(pack);
  return (
    <article data-testid="pack-card" data-pack={pack.id} className="flex h-full flex-col overflow-hidden rounded-[1.75rem] border border-plum/10 bg-white p-3 shadow-soft">
      <Link href={`/packs/${pack.slug}`} tabIndex={-1} aria-hidden><PackCover pack={pack} /></Link>
      <div className="flex flex-1 flex-col px-3 pb-3 pt-4">
        <p className="text-[0.72rem] font-medium uppercase tracking-[0.18em] text-plum/80">Signature Gift Pack · 3 experiences</p>
        <h3 className="mt-1 text-[1.45rem] font-medium leading-tight text-midnight">{pack.name}</h3>
        <p className="mt-2 text-[0.93rem] leading-relaxed text-charcoal/75">{pack.description}</p>
        <ul className="mt-3 space-y-1 text-sm text-charcoal/80">
          {pack.templateIds.map((id) => <li key={id} className="flex gap-2"><span aria-hidden className="text-plum">✦</span>{getTemplate(id)!.name}</li>)}
        </ul>
        <div className="mt-auto pt-4">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-plum/10 pt-3">
            <p className="font-heading text-[1.8rem] font-medium leading-none text-plum" data-testid="pack-price">{formatInr(pack.pricePaise)}</p>
            <p className="text-sm text-charcoal/75">
              <span className="sr-only">Individual combined value </span>
              <s data-testid="pack-value">{formatInr(value)}</s> individual combined value
            </p>
          </div>
          <p className="mt-1 text-sm font-medium text-plum" data-testid="pack-saving">You save {formatInr(saving)} ({packSavingsPercent(pack)}%) · one payment for all three</p>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <Link href={`/packs/${pack.slug}`} className="btn btn-ghost !min-h-11 !px-3 !py-2 text-sm">View Gift Pack<span className="sr-only">: {pack.name}</span></Link>
            <Link href={`/create/pack/${pack.slug}`} className="btn btn-primary !min-h-11 !px-3 !py-2 text-sm">Personalise Pack<span className="sr-only">: {pack.name}</span></Link>
          </div>
        </div>
      </div>
    </article>
  );
}
