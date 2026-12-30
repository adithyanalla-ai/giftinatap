import type { Metadata } from "next";
import Link from "next/link";
import { PackCard } from "@/components/catalog/PackCard";
import { Footer } from "@/components/home/Footer";
import { Nav } from "@/components/home/Nav";
import { availablePacks } from "@/lib/catalog/packs";
import { availabilityNote, DELIVERY_SUMMARY } from "@/lib/catalog/availability";

export const metadata: Metadata = {
  title: "Signature Gift Packs",
  description: "Curated sets of three personalised interactive digital gifts for one combined price in INR, delivered as private web links.",
  alternates: { canonical: "/packs" },
  openGraph: { title: "Signature Gift Packs", description: "Three personalised interactive digital gifts for one combined price, delivered as private web links.", url: "/packs" },
};

export default function PacksIndex() {
  const note = availabilityNote();
  return (
    <>
      <Nav />
      <main id="main" className="mx-auto max-w-7xl px-5 pb-16 pt-8 sm:px-8 sm:pt-12">
        <nav aria-label="Breadcrumb" className="text-sm text-charcoal/75"><Link href="/" className="text-plum underline-offset-4 hover:underline">Home</Link> <span aria-hidden>/</span> <span aria-current="page">Gift packs</span></nav>
        <h1 className="mt-4 text-4xl font-medium leading-tight text-midnight sm:text-5xl">Signature Gift Packs</h1>
        <p className="mt-3 max-w-3xl text-lg text-charcoal/80">Each pack is three separate personalised digital gifts for one combined price. You personalise, preview and share each one on its own. {DELIVERY_SUMMARY}</p>
        <p className="mt-3 max-w-3xl rounded-2xl bg-lavender/40 p-3 text-sm text-charcoal/85"><strong className="text-plum">{note.title}.</strong> {note.body}</p>
        <ul className="mt-8 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {availablePacks().map((p) => <li key={p.id}><PackCard pack={p} /></li>)}
        </ul>
        <p className="mt-8 text-sm text-charcoal/80">Prefer a single gift? <Link href="/create" className="text-plum underline">See all individual gifts and prices</Link>.</p>
      </main>
      <Footer />
    </>
  );
}
