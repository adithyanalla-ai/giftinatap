import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PackCheckout } from "@/components/packs/PackCheckout";
import { getPack } from "@/lib/catalog/packs";

export const metadata: Metadata = { title: "Gift pack checkout", robots: { index: false, follow: false } };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const pack = getPack(slug);
  if (!pack || pack.availability !== "available") notFound();
  return <PackCheckout packId={pack.id} />;
}
