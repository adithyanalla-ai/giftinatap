import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Wordmark } from "@/components/ui/Wordmark";
import { AccountMenu } from "@/components/account/AccountMenu";
import { SECTIONS, SECTION_GROUPS } from "@/lib/admin-sections";
import { SUPPORT_SECTIONS, adminAccess } from "@/lib/server/admin";

export const metadata: Metadata = { title: "Administration", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const access = await adminAccess();
  if (access.mode === "denied") notFound(); // signed-in non-admins and production without auth see a plain 404, never a hint that /admin exists
  if (access.mode === "login") redirect("/account/sign-in?next=/admin/overview");
  const sections = access.mode === "real" && !access.roles.includes("admin") ? SECTIONS.filter(([id]) => SUPPORT_SECTIONS.has(id)) : SECTIONS;
  return (
    <div className="min-h-screen bg-ivory">
      <header className="sticky top-0 z-40 border-b border-plum/10 bg-ivory/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <span className="flex items-center gap-3"><Wordmark imgClassName="h-9 sm:h-10" /><span className="rounded-full bg-plum px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-[0.14em] text-ivory">Admin</span></span>
          <span className="flex items-center gap-2"><Link href="/" className="hidden min-h-11 items-center px-3 text-sm text-plum underline-offset-4 hover:underline sm:inline-flex">View site</Link><AccountMenu /></span>
        </div>
      </header>
      {access.mode === "demo" && <div role="status" className="bg-gold/20 px-4 py-1.5 text-center text-xs text-midnight sm:text-sm">Demonstration view: real administration needs server-side sign-in and the admin role. All rows below are fixtures.</div>}
      {access.mode === "real" && <div role="status" className="bg-lavender/40 px-4 py-1.5 text-center text-xs text-midnight sm:text-sm">Signed in as {access.roles.join(", ")}. Every action is checked on the server. Customers&apos; private photos, videos, audio and messages are never shown here.</div>}
      <div className="mx-auto grid max-w-7xl gap-5 px-4 py-6 sm:px-6 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-8">
        <nav aria-label="Administration" data-testid="admin-nav" className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6 md:mx-0 md:flex-col md:overflow-visible md:px-0 md:sticky md:top-20 md:self-start">
          {SECTION_GROUPS.map(([group, ids]) => { const items = sections.filter(([id]) => (ids as readonly string[]).includes(id)); return items.length === 0 ? null : (
            <div key={group} role="group" aria-label={group} className="flex shrink-0 gap-1 md:flex-col">
              <span className="hidden px-4 pt-3 text-[11px] font-medium uppercase tracking-[0.16em] text-charcoal/60 md:block">{group}</span>
              {items.map(([id, label]) => <Link key={id} href={`/admin/${id}`} className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-plum/15 bg-white px-4 text-sm text-plum hover:bg-lavender/40 md:rounded-xl md:border-transparent md:bg-transparent">{label}</Link>)}
            </div>); })}
        </nav>
        <main id="main" className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
