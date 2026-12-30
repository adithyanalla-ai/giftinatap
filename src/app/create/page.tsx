import type { Metadata } from "next";
import Link from "next/link";
import { GiftCard } from "@/components/catalog/GiftCard";
import { Footer } from "@/components/home/Footer";
import { Nav } from "@/components/home/Nav";
import { TEMPLATES } from "@/lib/templates/registry";
import { availabilityNote, DELIVERY_SUMMARY } from "@/lib/catalog/availability";

export const metadata: Metadata = {
  title: "Explore all personalised digital gifts",
  description: "Twelve interactive digital gifts with prices in INR. Preview each one, personalise it with your photographs and messages, and share it as a private web link.",
  alternates: { canonical: "/create" },
  openGraph: { title: "Explore all personalised digital gifts", description: "Twelve interactive digital gifts with prices in INR, delivered as a private web link.", url: "/create" },
};

export default function CreateIndex() {
  const note = availabilityNote();
  return (
    <>
      <Nav />
      <main id="main" className="mx-auto max-w-7xl px-5 pb-16 pt-8 sm:px-8 sm:pt-12">
        <nav aria-label="Breadcrumb" className="text-sm text-charcoal/75"><Link href="/" className="text-plum underline-offset-4 hover:underline">Home</Link> <span aria-hidden>/</span> <span aria-current="page">All gifts</span></nav>
        <h1 className="mt-4 text-4xl font-medium leading-tight text-midnight sm:text-5xl">Personalised digital gifts, with prices</h1>
        <p className="mt-3 max-w-3xl text-lg text-charcoal/80">Choose an interactive experience, preview it, then personalise it with your photographs and heartfelt messages. {DELIVERY_SUMMARY}</p>
        <p className="mt-3 max-w-3xl rounded-2xl bg-lavender/40 p-3 text-sm text-charcoal/85"><strong className="text-plum">{note.title}.</strong> {note.body}</p>
        <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {TEMPLATES.map((t, i) => <li key={t.id}><GiftCard template={t} priority={i < 3} /></li>)}
        </ul>
        <p className="mt-8 text-sm text-charcoal/80">Prefer a set of three? See the <Link href="/packs" className="text-plum underline">Signature Gift Packs</Link>.</p>
      </main>
      <Footer />
    </>
  );
}
