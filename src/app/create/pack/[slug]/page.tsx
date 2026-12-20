import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PackWorkspace } from "@/components/packs/PackWorkspace";
import { PACKS, getPack } from "@/lib/catalog/packs";

export function generateStaticParams() { return PACKS.map((p) => ({ slug: p.slug })); }
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = getPack(slug);
  return { title: p ? `Prepare ${p.name}` : "Gift pack", robots: { index: false, follow: false } };
}
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const pack = getPack(slug);
  if (!pack || pack.availability !== "available") notFound();
  return <PackWorkspace packId={pack.id} />;
}
