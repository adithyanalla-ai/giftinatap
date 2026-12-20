import type { Metadata } from "next";
import { AppShell } from "@/components/shell/AppShell";
import { MyGifts } from "@/components/gifts/MyGifts";

export const metadata: Metadata = { title: "My gifts", robots: { index: false, follow: false } };
export default function GiftsPage() {
  return <AppShell wide current="/gifts"><MyGifts /></AppShell>;
}
