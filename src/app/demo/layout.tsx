import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fixturesAllowed } from "@/lib/gifts/repository";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Demonstration states", robots: { index: false, follow: false } };

/** Isolated demonstration screens for UI states that need a backend. 404 in production unless DEMO_FIXTURES=true. */
export default function DemoLayout({ children }: { children: React.ReactNode }) {
  if (!fixturesAllowed()) notFound();
  return children;
}
