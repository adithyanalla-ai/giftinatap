import Link from "next/link";
import { PACKS } from "@/lib/catalog/packs";
import { TEMPLATES } from "@/lib/templates/registry";
import { displayPricePaise, formatInr } from "@/lib/pricing";
import { availabilityNote, DELIVERY_SUMMARY } from "@/lib/catalog/availability";
import { Reveal } from "@/components/ui/Reveal";

/** What the business sells, stated plainly for first-time visitors and reviewers. Figures come from the authoritative price table and registries. */
export function ProductsServices() {
  const prices = TEMPLATES.map((t) => displayPricePaise(t.id)!).filter((p) => p > 0);
  const from = Math.min(...prices);
  const packs = PACKS.filter((p) => p.availability === "available");
  const note = availabilityNote();
  const wedding = TEMPLATES.filter((t) => t.features.includes("RSVP"));
  return (
    <section id="products-services" aria-labelledby="ps-title" data-testid="products-services" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-14 sm:px-8 sm:py-20">
      <Reveal className="mx-auto max-w-3xl text-center">
        <p className="text-[0.78rem] font-medium uppercase tracking-[0.22em] text-plum/85">Products and services</p>
        <h2 id="ps-title" className="mt-3 text-balance text-3xl font-medium leading-tight text-midnight sm:text-5xl">Personalised Digital Gifts for Every Special Moment</h2>
        <p className="mx-auto mt-4 max-w-2xl text-base text-charcoal/80 sm:text-lg">Create beautiful interactive digital gifts personalised with your photographs, heartfelt messages and cinematic animations. Choose an experience, make it your own and share a unique digital surprise with someone special.</p>
      </Reveal>
      <ul className="mt-10 grid gap-5 md:grid-cols-3">
        <li className="rounded-3xl border border-plum/15 bg-white p-6 shadow-soft">
          <h3 className="text-xl font-medium text-midnight">{TEMPLATES.length} individual digital gifts</h3>
          <p className="mt-2 text-sm text-charcoal/80">Birthdays, love, apology, friendship and memories. Each is an interactive experience you personalise with names, messages and your own photographs.</p>
          <p className="mt-3 font-heading text-2xl text-plum" data-testid="ps-from-price">From {formatInr(from)}</p>
          <p className="text-xs text-charcoal/75">One payment per gift, in Indian rupees.</p>
          <Link href="/create" className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-plum underline-offset-4 hover:underline">See all gifts and prices</Link>
        </li>
        <li className="rounded-3xl border border-plum/15 bg-white p-6 shadow-soft">
          <h3 className="text-xl font-medium text-midnight">{packs.length} Signature Gift Packs</h3>
          <p className="mt-2 text-sm text-charcoal/80">Curated sets of three experiences for one combined price, each personalised and shared separately.</p>
          <p className="mt-3 font-heading text-2xl text-plum">From {formatInr(Math.min(...packs.map((p) => p.pricePaise)))}</p>
          <p className="text-xs text-charcoal/75">One payment for all three.</p>
          <Link href="/packs" className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-plum underline-offset-4 hover:underline">See all gift packs</Link>
        </li>
        <li className="rounded-3xl border border-plum/15 bg-white p-6 shadow-soft">
          <h3 className="text-xl font-medium text-midnight">Digital wedding invitations</h3>
          <p className="mt-2 text-sm text-charcoal/80">Interactive invitations with a schedule, venue and gallery, and an RSVP that lets guests reply from the link.</p>
          <p className="mt-3 text-sm text-charcoal/80">{wedding.map((t) => t.name).join(" and ")}.</p>
          <Link href={`/products/${wedding[0]?.slug ?? ""}`} className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-plum underline-offset-4 hover:underline">See the wedding invitations</Link>
        </li>
      </ul>
      <div className="mx-auto mt-8 grid max-w-4xl gap-4 text-sm text-charcoal/85 sm:grid-cols-2">
        <div className="rounded-2xl bg-lavender/35 p-4"><p className="font-medium text-plum">How it works</p><ol className="mt-1 list-decimal space-y-0.5 pl-5"><li>Choose an experience and preview it.</li><li>Add your photographs and messages in the Studio.</li><li>Publish it and share its private link.</li></ol></div>
        <div className="rounded-2xl bg-lavender/35 p-4"><p className="font-medium text-plum">Digital delivery</p><p className="mt-1">{DELIVERY_SUMMARY} <Link href="/digital-delivery" className="underline">Delivery policy</Link></p></div>
      </div>
      <p data-testid="ps-availability" className="mx-auto mt-5 max-w-3xl rounded-2xl border border-plum/15 bg-white/80 p-4 text-center text-sm text-charcoal/85"><strong className="text-plum">{note.title}.</strong> {note.body}</p>
    </section>
  );
}
