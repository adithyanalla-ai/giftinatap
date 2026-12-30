import { TrackOnce } from "@/components/TrackOnce";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Thumb } from "@/components/catalog/Thumb";
import { Footer } from "@/components/home/Footer";
import { Nav } from "@/components/home/Nav";
import { TEMPLATES, getTemplate } from "@/lib/templates/registry";
import { displayPricePaise, formatInr, taxNote } from "@/lib/pricing";
import { availabilityNote, DELIVERY_SUMMARY } from "@/lib/catalog/availability";
import { siteConfig } from "@/lib/site-config";
import { brand } from "@/lib/brand";

export function generateStaticParams() { return TEMPLATES.map((t) => ({ slug: t.slug })); }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const t = getTemplate((await params).slug);
  if (!t) return { title: "Gift not found", robots: { index: false, follow: false } };
  const price = formatInr(displayPricePaise(t.id)!);
  const description = `${t.blurb} ${price}, delivered digitally as a private web link.`;
  return { title: `${t.name} · personalised digital gift`, description, alternates: { canonical: `/products/${t.slug}` }, openGraph: { title: `${t.name} · ${brand.brandName}`, description, url: `/products/${t.slug}` } };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const t = getTemplate((await params).slug);
  if (!t) notFound();
  const paise = displayPricePaise(t.id)!;
  const note = availabilityNote();
  const fields = t.fields.map((f) => f.label);
  const ld = { "@context": "https://schema.org", "@type": "Product", name: t.name, description: t.blurb, url: `${siteConfig.url}/products/${t.slug}`, image: `${siteConfig.url}${t.thumbnail.src.replace("-800", "-1200")}`, brand: { "@type": "Brand", name: siteConfig.name }, category: "Personalised digital gift", offers: { "@type": "Offer", price: (paise / 100).toFixed(2), priceCurrency: "INR", url: `${siteConfig.url}/products/${t.slug}` } };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <TrackOnce event="product_view" props={{ template: t.id }} id={t.id} />
      <Nav />
      <main id="main" className="mx-auto max-w-6xl px-5 pb-16 pt-8 sm:px-8 sm:pt-12">
        <nav aria-label="Breadcrumb" className="text-sm text-charcoal/75"><Link href="/create" className="text-plum underline-offset-4 hover:underline">All gifts</Link> <span aria-hidden>/</span> <span aria-current="page">{t.name}</span></nav>
        <section aria-labelledby="pd-h" className="mt-5 grid items-start gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
          <div className="overflow-hidden rounded-[1.75rem] border border-plum/10 bg-white shadow-soft"><Thumb template={t} priority sizes="(min-width:1024px) 560px, 94vw" /></div>
          <div>
            <p className="text-[0.78rem] font-medium uppercase tracking-[0.22em] text-plum/85">{t.occasionLabel} · Personalised digital gift</p>
            <h1 id="pd-h" className="mt-2 text-4xl font-medium leading-[1.05] text-midnight sm:text-5xl">{t.name}</h1>
            <p className="mt-4 text-lg text-charcoal/80">{t.blurb}</p>
            <div className="mt-6 rounded-3xl border border-plum/15 bg-white p-5 shadow-soft">
              <p className="font-heading text-4xl font-medium text-plum" data-testid="product-price">{formatInr(paise)}</p>
              <p className="mt-1 text-sm text-charcoal/80">One payment for this gift, in Indian rupees. {taxNote()}</p>
              <p className="mt-3 text-sm text-charcoal/85"><strong>Delivery:</strong> {DELIVERY_SUMMARY}</p>
              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <Link href={`/preview/${t.slug}`} className="btn btn-ghost flex-1">Preview Experience</Link>
                <Link href={`/create/${t.id}`} className="btn btn-primary flex-1">Make It Yours</Link>
              </div>
              <p className="mt-3 text-xs text-charcoal/80"><strong className="text-plum">{note.title}.</strong> {note.body}</p>
            </div>
          </div>
        </section>
        <section className="mt-12 grid gap-8 md:grid-cols-2">
          <div><h2 className="text-2xl font-medium text-midnight">What is included</h2><ul className="mt-3 space-y-1.5 text-charcoal/85">{t.features.map((f) => <li key={f} className="flex gap-2"><span aria-hidden className="text-plum">✦</span>{f}</li>)}<li className="flex gap-2"><span aria-hidden className="text-plum">✦</span>A private share link for the finished gift</li></ul></div>
          <div><h2 className="text-2xl font-medium text-midnight">What you personalise</h2><ul className="mt-3 space-y-1.5 text-charcoal/85">{t.photoSlots > 0 && <li className="flex gap-2"><span aria-hidden className="text-plum">✦</span>Up to {t.photoSlots} of your own photographs</li>}{fields.map((f) => <li key={f} className="flex gap-2"><span aria-hidden className="text-plum">✦</span>{f}</li>)}</ul></div>
        </section>
        <p className="mt-10 text-sm text-charcoal/80">Questions? <Link href="/contact" className="text-plum underline">Contact support</Link>. See the <Link href="/refunds" className="text-plum underline">refund policy</Link> and <Link href="/digital-delivery" className="text-plum underline">digital delivery policy</Link>.</p>
      </main>
      <Footer />
    </>
  );
}
