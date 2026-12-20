import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/shell/AppShell";
import { PublishFlow } from "@/components/commerce/PublishFlow";
import { getTemplate } from "@/lib/templates/registry";

export const metadata: Metadata = { title: "Publish your gift", robots: { index: false, follow: false } };
export default async function PublishPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ d?: string }> }) {
  const { id } = await params; const { d } = await searchParams;
  const t = getTemplate(id);
  if (!t) notFound();
  return <AppShell><PublishFlow meta={t} draftId={typeof d === "string" ? d : null} /></AppShell>;
}
