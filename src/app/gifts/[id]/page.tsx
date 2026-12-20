import type { Metadata } from "next";
import { AppShell } from "@/components/shell/AppShell";
import { GiftDetails } from "@/components/gifts/GiftDetails";

export const metadata: Metadata = { title: "Gift details", robots: { index: false, follow: false } };
export default async function GiftPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AppShell current="/gifts"><GiftDetails id={id} /></AppShell>;
}
