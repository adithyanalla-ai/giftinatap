import Link from "next/link";
import { AppShell } from "@/components/shell/AppShell";
import { Icon, type IconName } from "@/components/ui/Icon";

export const ACCOUNT_SECTIONS: readonly { id: string; label: string; href: string; icon: IconName; group: "Overview" | "Gifts" | "Library" | "Billing" | "Account" }[] = [
  { id: "overview", label: "Account overview", href: "/account/overview", icon: "home", group: "Overview" },
  { id: "gifts", label: "My Gifts", href: "/gifts", icon: "gift", group: "Gifts" },
  { id: "drafts", label: "Saved Drafts", href: "/gifts?tab=drafts", icon: "draft", group: "Gifts" },
  { id: "packs", label: "My Gift Packs", href: "/gifts?tab=packs", icon: "pack", group: "Gifts" },
  { id: "published", label: "Published Gifts", href: "/gifts?tab=published", icon: "globe", group: "Gifts" },
  { id: "media", label: "My Media", href: "/account/media", icon: "image", group: "Library" },
  { id: "transactions", label: "Transaction History", href: "/orders", icon: "receipt", group: "Billing" },
  { id: "receipts", label: "Receipts and Invoices", href: "/account/receipts", icon: "invoice", group: "Billing" },
  { id: "profile", label: "My Profile", href: "/account/profile", icon: "user", group: "Account" },
  { id: "privacy", label: "Privacy and Security", href: "/account/privacy", icon: "shield", group: "Account" },
  { id: "help", label: "Help and Support", href: "/account/help", icon: "help", group: "Account" },
] as const;
export type AccountSectionId = "overview" | "gifts" | "drafts" | "packs" | "published" | "media" | "transactions" | "receipts" | "profile" | "privacy" | "help";

/** Frame for every signed-in customer screen: the same navigation on each, so nothing is more than one tap away. */
export function AccountShell({ section, title, intro, children }: { section: AccountSectionId; title: string; intro?: string; children: React.ReactNode }) {
  const groups = ["Overview", "Gifts", "Library", "Billing", "Account"] as const;
  return (
    <AppShell wide current="/account/overview">
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
        {/* Phone and tablet: one scrolling row of icon pills. Desktop: grouped sidebar. */}
        <nav aria-label="Your account" data-testid="account-nav" className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          <ul className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 lg:hidden">
            {ACCOUNT_SECTIONS.map((s) => (
              <li key={s.id} className="shrink-0">
                <Link href={s.href} aria-current={s.id === section ? "page" : undefined} className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm ${s.id === section ? "border-plum bg-plum text-ivory" : "border-plum/15 bg-white text-charcoal/85"}`}><Icon name={s.icon} className="h-[18px] w-[18px]" />{s.label}</Link>
              </li>
            ))}
          </ul>
          <div className="hidden space-y-5 lg:block">
            {groups.map((g) => (
              <div key={g}>
                {g !== "Overview" && <p className="mb-1 px-3 text-[11px] font-medium uppercase tracking-[0.18em] text-plum/70">{g}</p>}
                <ul>
                  {ACCOUNT_SECTIONS.filter((s) => s.group === g).map((s) => (
                    <li key={s.id}>
                      <Link href={s.href} aria-current={s.id === section ? "page" : undefined} className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm transition-colors ${s.id === section ? "bg-lavender/60 font-medium text-plum" : "text-charcoal/85 hover:bg-lavender/30"}`}><Icon name={s.icon} className="h-5 w-5" />{s.label}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </nav>
        <div className="min-w-0">
          <h1 className="text-3xl font-medium text-midnight sm:text-4xl">{title}</h1>
          {intro && <p className="mt-1.5 max-w-2xl text-sm text-charcoal/75">{intro}</p>}
          <div className="mt-5">{children}</div>
        </div>
      </div>
    </AppShell>
  );
}
