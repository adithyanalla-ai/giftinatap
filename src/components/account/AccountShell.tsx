import Link from "next/link";
import { AppShell } from "@/components/shell/AppShell";

export const ACCOUNT_SECTIONS = [
  { id: "overview", label: "Account overview", href: "/account/overview" },
  { id: "gifts", label: "My Gifts", href: "/gifts" },
  { id: "drafts", label: "Saved Drafts", href: "/gifts?tab=drafts" },
  { id: "packs", label: "My Gift Packs", href: "/gifts?tab=packs" },
  { id: "published", label: "Published Gifts", href: "/gifts?tab=published" },
  { id: "media", label: "My Media", href: "/account/media" },
  { id: "transactions", label: "Transaction History", href: "/orders" },
  { id: "receipts", label: "Receipts and Invoices", href: "/account/receipts" },
  { id: "profile", label: "My Profile", href: "/account/profile" },
  { id: "privacy", label: "Privacy and Security", href: "/account/privacy" },
  { id: "help", label: "Help and Support", href: "/account/help" },
] as const;
export type AccountSectionId = (typeof ACCOUNT_SECTIONS)[number]["id"];

/** Frame for every signed-in customer screen: the same navigation on each, so nothing is more than one tap away. */
export function AccountShell({ section, title, intro, children }: { section: AccountSectionId; title: string; intro?: string; children: React.ReactNode }) {
  return (
    <AppShell wide current="/account/overview">
      <div className="grid gap-8 lg:grid-cols-[14rem_1fr]">
        <nav aria-label="Your account" className="lg:sticky lg:top-6 lg:self-start">
          <ul className="flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0">
            {ACCOUNT_SECTIONS.map((s) => (
              <li key={s.id} className="shrink-0">
                <Link href={s.href} aria-current={s.id === section ? "page" : undefined} className={`inline-flex min-h-11 w-full items-center rounded-full px-4 text-sm lg:rounded-xl ${s.id === section ? "bg-lavender/60 font-medium text-plum" : "text-charcoal/80 hover:bg-lavender/30"}`}>{s.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0">
          <h1 className="text-4xl font-medium text-midnight">{title}</h1>
          {intro && <p className="mt-2 max-w-2xl text-charcoal/80">{intro}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </AppShell>
  );
}
