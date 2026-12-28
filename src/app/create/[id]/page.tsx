import type { Metadata } from "next";
import { TrackOnce } from "@/components/TrackOnce";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Editor } from "@/components/editor/Editor";
import { TEMPLATES, getTemplate } from "@/lib/templates/registry";

export const dynamicParams = false; // unknown template ids are a real 404 at routing level

export function generateStaticParams() {
  return TEMPLATES.map((t) => ({ id: t.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const t = getTemplate(id);
  return { title: t ? `Make ${t.name} yours` : "Create", robots: { index: false, follow: false } };
}

export default async function CreatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = getTemplate(id);
  if (!t) notFound();
  return (
    <main id="main">
      <TrackOnce event="studio_enter" props={{ template: t.id }} id={t.id} />
      <Suspense fallback={<div className="min-h-screen bg-ivory" aria-busy />}>
        <Editor meta={t} />
      </Suspense>
    </main>
  );
}
