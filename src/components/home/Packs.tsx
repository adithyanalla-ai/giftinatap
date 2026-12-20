import { PackCard } from "@/components/catalog/PackCard";
import { CollectionTabs } from "@/components/home/Boutique";
import { Reveal } from "@/components/ui/Reveal";
import { availablePacks } from "@/lib/catalog/packs";

/** SECTION — Signature Gift Packs. */
export function Packs() {
  const packs = availablePacks();
  return (
    <section id="packs" aria-labelledby="packs-title" className="relative scroll-mt-20 overflow-hidden px-5 pb-14 pt-10 sm:px-8 sm:pb-18 sm:pt-14">
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(255,248,240,0), rgba(246,217,227,0.55) 22%, rgba(220,211,245,0.5) 78%, rgba(255,248,240,0))" }} />
      <div className="relative mx-auto max-w-7xl">
        <Reveal className="mx-auto max-w-3xl text-center">
          <CollectionTabs current="packs" />
          <p className="text-[0.78rem] font-medium uppercase tracking-[0.22em] text-plum/85">Signature Gift Packs</p>
          <h2 id="packs-title" className="mt-3 text-balance text-4xl font-medium leading-[1.05] text-midnight sm:text-5xl lg:text-[3.4rem]">
            One feeling. <em className="whitespace-nowrap italic text-plum">More ways</em> to say it.
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-base text-charcoal/75 sm:text-lg">
            Discover thoughtfully curated collections of three personalised digital experiences, designed for the people and moments that matter most.
          </p>
          <p className="mx-auto mt-3 max-w-xl text-sm text-charcoal/75">Each experience in a pack is personalised, previewed and published on its own, so you can prepare them at different times.</p>
        </Reveal>
        <ul className="mt-10 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {packs.map((p) => <li key={p.id}><PackCard pack={p} /></li>)}
        </ul>
      </div>
    </section>
  );
}
