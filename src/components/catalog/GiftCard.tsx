import Link from "next/link";
import { formatInr } from "@/lib/pricing";
import { displayPricePaise } from "@/lib/pricing";
import type { TemplateMeta } from "@/lib/templates/types";
import { Thumb } from "./Thumb";

/** Premium product listing: the cinematic thumbnail is the focal point. No device mockup, no overlays, no auto-rotation. */
export function GiftCard({ template: t, priority = false }: { template: TemplateMeta; priority?: boolean }) {
  const price = displayPricePaise(t.id)!;
  return (
    <article data-testid="gift-card" data-template={t.id} className="group flex h-full flex-col overflow-hidden rounded-[1.5rem] border border-plum/10 bg-white shadow-soft transition-shadow duration-300 hover:shadow-[0_18px_40px_-18px_rgba(107,54,87,0.45)]">
      <Link href={`/preview/${t.slug}`} tabIndex={-1} aria-hidden className="relative block overflow-hidden">
        <Thumb template={t} priority={priority} alt="" sizes="(min-width:1024px) 400px, (min-width:640px) 45vw, 92vw" className="transition-transform duration-700 [transition-timing-function:var(--ease-soft)] group-hover:scale-[1.03]" />
      </Link>
      <div className="flex flex-1 flex-col px-5 pb-5 pt-4">
        <p className="text-[0.72rem] font-medium uppercase tracking-[0.18em] text-plum/80">{t.occasionLabel}</p>
        <h3 className="mt-1 text-[1.45rem] font-medium leading-tight text-midnight">{t.name}</h3>
        <p className="mt-2 flex-1 text-[0.93rem] leading-relaxed text-charcoal/75">{t.blurb}</p>
        <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-plum/10 pt-3">
          <p className="font-heading text-[1.7rem] font-medium leading-none text-plum" data-testid="gift-price">{formatInr(price)}</p>
          <p className="text-xs text-charcoal/75">One-time payment per gift</p>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <Link href={`/preview/${t.slug}`} className="btn btn-ghost !min-h-11 !px-3 !py-2 text-sm">
            Preview Experience<span className="sr-only"> of {t.name}</span>
          </Link>
          <Link href={`/create/${t.id}`} className="btn btn-primary !min-h-11 !px-3 !py-2 text-sm">
            Make It Yours<span className="sr-only">: {t.name}</span>
          </Link>
        </div>
      </div>
    </article>
  );
}
