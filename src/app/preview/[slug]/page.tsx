import { TrackOnce } from "@/components/TrackOnce";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TEMPLATES, getTemplate } from "@/lib/templates/registry";
import { PreviewClient } from "./PreviewClient";
import { brand } from "@/lib/brand";

export function generateStaticParams() {
  return TEMPLATES.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const t = getTemplate(slug);
  if (!t) return {};
  return {
    title: `${t.name} — sample experience`,
    description: t.blurb,
    alternates: { canonical: `/preview/${t.slug}` },
    openGraph: { title: `${t.name} · ${brand.brandName}`, description: t.blurb, images: [{ url: t.thumbnail.src.replace("-800", "-1200"), width: 1200, height: 900, alt: t.thumbnail.alt }] },
  };
}

export default async function PreviewPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = getTemplate(slug);
  if (!t) notFound();
  return <><TrackOnce event="gift_preview" props={{ template: t.id }} id={t.id} /><PreviewClient templateId={t.id} /></>;
}
