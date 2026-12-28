import { TrackOnce } from "@/components/TrackOnce";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PackCover } from "@/components/catalog/PackCover";
import { Thumb } from "@/components/catalog/Thumb";
import { EnquiryDialog } from "@/components/forms/EnquiryDialog";
import { Footer } from "@/components/home/Footer";
import { Nav } from "@/components/home/Nav";
import { PACKS, availablePacks, getPack, packSavingsPaise, packSavingsPercent, packValuePaise } from "@/lib/catalog/packs";
import { displayPricePaise, formatInr, taxNote } from "@/lib/pricing";
import { siteConfig } from "@/lib/site-config";
import { getTemplate } from "@/lib/templates/registry";
import { brand } from "@/lib/brand";

export function generateStaticParams() { return PACKS.map((p) => ({ slug: p.slug })); }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = getPack(slug);
  if (!p || p.availability !== "available") return { title: "Gift pack not found", robots: { index: false, follow: false } };
  const first = getTemplate(p.templateIds[0])!;
  const title = `${p.name} · three personalised digital gifts`;
  const description = `${p.description} ${formatInr(p.pricePaise)} for all three, against ${formatInr(packValuePaise(p))} individually.`;
  return {
    title, description, alternates: { canonical: `/packs/${p.slug}` },
    openGraph: { title: `${p.name} · ${brand.brandName}`, description, url: `/packs/${p.slug}`, images: [{ url: `${first.thumbnail.src.replace("-800", "-1200")}`, width: 1200, height: 900, alt: first.thumbnail.alt }] },
  };
}

export default async function PackPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const pack = getPack(slug);
  if (!pack || pack.availability !== "available") notFound();
  const value = packValuePaise(pack), saving = packSavingsPaise(pack);
  const items = pack.templateIds.map((id) => getTemplate(id)!);
  const lead = items[0]!;
  const ld = {
    "@context": "https://schema.org", "@type": "Product", name: pack.name, description: pack.description, url: `${siteConfig.url}/packs/${pack.slug}`,
    image: `${siteConfig.url}${lead.thumbnail.src.replace("-800", "-1200")}`, brand: { "@type": "Brand", name: siteConfig.name },
    offers: { "@type": "Offer", price: (pack.pricePaise / 100).toFixed(2), priceCurrency: "INR", url: `${siteConfig.url}/packs/${pack.slug}` },
  };
  const others = availablePacks().filter((p) => p.id !== pack.id).slice(0, 3);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <TrackOnce event="product_view" props={{ pack: pack.slug }} id={pack.slug} />
      <Nav />
      <main id="main" className="mx-auto max-w-6xl px-5 pb-16 pt-8 sm:px-8 sm:pt-12">
        <nav aria-label="Breadcrumb" className="text-sm text-charcoal/75"><Link href="/#packs" className="text-plum underline-offset-4 hover:underline">Gift packs</Link> <span aria-hidden>/</span> <span aria-current="page">{pack.name}</span></nav>

        <section aria-labelledby="pack-h" className="mt-5 grid items-center gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
          <PackCover pack={pack} priority sizes="(min-width:1024px) 560px, 94vw" />
          <div>
            <p className="text-[0.78rem] font-medium uppercase tracking-[0.22em] text-plum/85">Signature Gift Pack · 3 experiences</p>
            <h1 id="pack-h" className="mt-2 text-4xl font-medium leading-[1.05] text-midnight sm:text-5xl">{pack.name}</h1>
            <p className="mt-4 text-lg text-charcoal/80">{pack.description}</p>
            {pack.note && <p className="mt-3 rounded-2xl bg-lavender/40 p-3 text-sm text-charcoal/85">{pack.note}</p>}
            <div className="mt-6 rounded-3xl border border-plum/15 bg-white p-5 shadow-soft">
              <p className="font-heading text-4xl font-medium text-plum" data-testid="pack-price">{formatInr(pack.pricePaise)}</p>
              <p className="mt-1 text-sm text-charcoal/80">One payment for all three experiences.</p>
              <dl className="mt-4 space-y-1.5 border-t border-plum/10 pt-3 text-sm">
                <div className="flex justify-between"><dt>Individual combined value</dt><dd><s data-testid="pack-value">{formatInr(value)}</s></dd></div>
                <div className="flex justify-between font-medium text-plum"><dt>Your saving</dt><dd data-testid="pack-saving">{formatInr(saving)} ({packSavingsPercent(pack)}%)</dd></div>
              </dl>
              <p className="mt-3 text-xs text-charcoal/75">{taxNote()}</p>
              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <Link href={`/create/pack/${pack.slug}`} className="btn btn-primary flex-1">Personalise This Pack</Link>
                <EnquiryDialog label="Enquire about this pack" type="pack-enquiry" packId={pack.id} title={`Enquire about ${pack.name}`} intro="Ask a question or tell us what you have in mind. Only what you type here is sent." className="btn btn-ghost flex-1" />
              </div>
              <p className="mt-3 text-xs text-charcoal/75">Online payment and publishing are not switched on yet. Preparing a pack saves drafts on this device only and costs nothing.</p>
            </div>
          </div>
        </section>

        <section aria-labelledby="inc-h" className="mt-14">
          <h2 id="inc-h" className="text-3xl font-medium text-midnight">Three experiences, each its own gift</h2>
          <p className="mt-2 max-w-3xl text-charcoal/80">These are three separate interactive gifts, not one long website. Personalise each one independently, now or later, and share each with a different person or moment if you wish.</p>
          <ul className="mt-6 grid gap-6 md:grid-cols-3">
            {items.map((t) => (
              <li key={t.id} data-testid="pack-item" className="flex flex-col overflow-hidden rounded-[1.5rem] border border-plum/10 bg-white shadow-soft">
                <Thumb template={t} sizes="(min-width:768px) 340px, 92vw" alt="" />
                <div className="flex flex-1 flex-col p-5">
                  <p className="text-[0.72rem] font-medium uppercase tracking-[0.18em] text-plum/80">{t.occasionLabel}</p>
                  <h3 className="mt-1 text-xl font-medium text-midnight">{t.name}</h3>
                  <p className="mt-2 flex-1 text-sm text-charcoal/75">{t.blurb}</p>
                  <p className="mt-3 text-sm text-charcoal/80">Sold individually for <strong className="text-plum">{formatInr(displayPricePaise(t.id)!)}</strong></p>
                  <Link href={`/preview/${t.slug}`} className="btn btn-ghost mt-4 !min-h-11 text-sm">Preview {t.name}</Link>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="how-h" className="mt-14 grid gap-8 lg:grid-cols-2">
          <div>
            <h2 id="how-h" className="text-3xl font-medium text-midnight">How a pack works</h2>
            <ol className="mt-4 space-y-3 text-charcoal/85">
              <li><strong>1. Preview all three.</strong> Open each real interactive experience before deciding.</li>
              <li><strong>2. Prepare at your own pace.</strong> You are not asked to finish all three at once; progress is kept on this device.</li>
              <li><strong>3. Publish separately.</strong> When publishing opens, each gift is published and shared on its own.</li>
            </ol>
          </div>
          <div>
            <h2 className="text-3xl font-medium text-midnight">Good to know</h2>
            <ul className="mt-4 space-y-2 text-charcoal/85">
              <li>Checkout, publishing and cloud saving are pending activation. Nothing here has been purchased.</li>
              <li>Combined value is the sum of the three gifts&apos; current individual prices, not a former price.</li>
              <li>Draft saving needs no account and sends nothing anywhere.</li>
            </ul>
          </div>
        </section>

        <section aria-labelledby="more-h" className="mt-14">
          <h2 id="more-h" className="text-2xl font-medium text-midnight">More gift packs</h2>
          <ul className="mt-4 grid gap-4 sm:grid-cols-3">
            {others.map((p) => <li key={p.id}><Link href={`/packs/${p.slug}`} className="block rounded-2xl border border-plum/15 bg-white p-4 shadow-soft hover:border-plum/40"><span className="font-heading text-lg text-plum">{p.name}</span><span className="mt-1 block text-sm text-charcoal/75">{formatInr(p.pricePaise)} for three</span></Link></li>)}
          </ul>
        </section>
      </main>
      <Footer />
    </>
  );
}
