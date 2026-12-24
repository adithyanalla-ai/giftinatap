import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SECTIONS } from "@/lib/admin-sections";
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
      {access.mode === "demo" && <div role="status" className="bg-gold/20 px-4 py-2 text-center text-sm text-midnight">Demonstration view. Real administration needs server-side sign-in and the admin role, which are not configured. All rows below are fixtures.</div>}
      {access.mode === "real" && <div role="status" className="bg-lavender/40 px-4 py-2 text-center text-sm text-midnight">Signed in as {access.user.email} ({access.roles.join(", ")}). Every action is checked on the server.</div>}
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 md:grid-cols-[13rem_1fr]">
        <nav aria-label="Administration" className="flex flex-wrap gap-1 md:flex-col">
          {sections.map(([id, label]) => <Link key={id} href={`/admin/${id}`} className="inline-flex min-h-11 items-center rounded-full px-4 text-sm text-plum hover:bg-lavender/40 md:rounded-xl">{label}</Link>)}
        </nav>
        <main id="main">{children}</main>
      </div>
    </div>
  );
}
