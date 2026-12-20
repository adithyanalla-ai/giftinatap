import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { adminAccess } from "@/lib/server/admin";

export const metadata: Metadata = { title: "Administration", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export const SECTIONS = [
  ["overview", "Overview"], ["customers", "Customers"], ["gifts", "Gifts"], ["templates", "Templates"], ["orders", "Orders"], ["payments", "Payments"],
  ["responses", "Responses"], ["pricing", "Pricing"], ["discounts", "Discounts"], ["settings", "Settings"],
] as const;

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  if (adminAccess() === "denied") notFound(); // production: the route does not exist until real auth is configured
  return (
    <div className="min-h-screen bg-ivory">
      <div role="status" className="bg-gold/20 px-4 py-2 text-center text-sm text-midnight">Demonstration view. Real administration needs server-side sign-in and the admin role, which are not configured. All rows below are fixtures.</div>
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 md:grid-cols-[13rem_1fr]">
        <nav aria-label="Administration" className="flex flex-wrap gap-1 md:flex-col">
          {SECTIONS.map(([id, label]) => <Link key={id} href={`/admin/${id}`} className="inline-flex min-h-11 items-center rounded-full px-4 text-sm text-plum hover:bg-lavender/40 md:rounded-xl">{label}</Link>)}
        </nav>
        <main id="main">{children}</main>
      </div>
    </div>
  );
}
