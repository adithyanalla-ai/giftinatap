"use client";
import Link from "next/link";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Thumb } from "@/components/catalog/Thumb";
import { EmptyState } from "@/components/gifts/MyGifts";
import { Notice } from "@/components/shell/AppShell";
import { publicCapabilities, unavailableCopy } from "@/lib/config";
import { formatBytes } from "@/lib/media/limits";
import { useAccount } from "./AccountProvider";
import { useDashboardData } from "./useDashboardData";

const when = (t: number) => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/** Real numbers only, read from the customer's own account and this device. A card shows only when its source answered; nothing is estimated or padded. */
export function AccountOverview() {
  const { status, displayName } = useAccount();
  const caps = publicCapabilities();
  const d = useDashboardData({ orders: true });

  if (status === "loading") return <div className="h-40 animate-pulse rounded-3xl bg-lavender/30" aria-busy aria-label="Loading your account" />;
  if (status !== "signed-in") return (
    <div className="space-y-4" data-testid="overview-signed-out">
      <EmptyState title={caps.auth ? "Sign in to see your account" : "Accounts aren't switched on yet"} body={caps.auth ? "Your gifts, media and transactions are kept private to your account." : unavailableCopy("auth")} action={caps.auth ? { href: "/account/sign-in?next=/account/overview", label: "Log in" } : { href: "/#collection", label: "Explore gifts" }} />
      {d.localOnly > 0 && <p className="text-center text-sm text-charcoal/80">You have {d.localOnly} draft{d.localOnly === 1 ? "" : "s"} saved on this device. <Link href="/gifts" className="text-plum underline">Open My Gifts</Link></p>}
    </div>
  );
  if (d.status === "loading") return <div className="h-40 animate-pulse rounded-3xl bg-lavender/30" aria-busy aria-label="Loading your account" />;

  const stats: { icon: IconName; label: string; value: string; href: string; note?: string }[] = [
    { icon: "draft", label: "Saved drafts", value: String(d.drafts), href: "/gifts?tab=drafts", note: d.localOnly ? `${d.localOnly} on this device` : undefined },
    { icon: "globe", label: "Published gifts", value: String(d.published), href: "/gifts?tab=published" },
    { icon: "pack", label: "Gift packs", value: String(d.packs), href: "/gifts?tab=packs" },
    ...(d.usage ? [{ icon: "image" as IconName, label: "My Media", value: `${d.usage.assets} item${d.usage.assets === 1 ? "" : "s"}`, href: "/account/media", note: `${formatBytes(d.usage.used)} of ${formatBytes(d.usage.quota)} used` }] : []),
  ];
  const pct = d.usage ? Math.min(100, Math.round((d.usage.used / Math.max(1, d.usage.quota)) * 100)) : 0;

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-plum to-[#8b5a78] p-6 text-ivory shadow-soft sm:p-8" aria-label="Welcome">
        <h2 className="font-heading text-3xl font-medium sm:text-4xl" data-testid="overview-greeting">{displayName ? `Hello, ${displayName}` : "Hello"}</h2>
        {!displayName && <p className="mt-1 text-sm text-ivory/85">Add a display name in <Link href="/account/profile" className="underline">My Profile</Link> to personalise your space.</p>}
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/#collection" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-peach px-5 text-sm font-medium text-midnight"><Icon name="plus" className="h-4 w-4" />Create a Gift</Link>
          {d.latest && <Link href={d.latest.href} data-testid="overview-continue" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-ivory/50 px-5 text-sm font-medium text-ivory hover:bg-ivory/10"><Icon name="draft" className="h-4 w-4" />Continue “{d.latest.name.length > 28 ? `${d.latest.name.slice(0, 27)}…` : d.latest.name}”</Link>}
        </div>
      </section>

      {d.status === "partial" && <Notice title="Some details couldn't load">Refresh to try again. What loaded is shown below.</Notice>}

      {!d.hasAnything ? (
        <EmptyState title="Your first gift starts here" body="Pick an experience, add your photos and words, and it is saved to your account as you go. You don't need to buy anything to save a draft." action={{ href: "/#collection", label: "Create your first gift" }} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Account summary">
          {stats.map((c) => (
            <li key={c.label}><Link href={c.href} className="flex h-full flex-col rounded-2xl border border-plum/15 bg-white p-4 transition-shadow hover:shadow-soft">
              <span className="flex items-center gap-2 text-sm text-charcoal/75"><Icon name={c.icon} className="h-[18px] w-[18px] text-plum" />{c.label}</span>
              <span className="mt-2 text-3xl font-medium text-midnight">{c.value}</span>
              {c.note && <span className="mt-1 text-xs text-charcoal/70">{c.note}</span>}
            </Link></li>
          ))}
        </ul>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
        {d.activity.length > 0 && (
          <section aria-label="Recent activity" className="rounded-3xl border border-plum/15 bg-white p-5">
            <h3 className="text-lg font-medium text-midnight">Recent activity</h3>
            <ul className="mt-2 divide-y divide-plum/10">{d.activity.map((a, i) => <li key={i}><Link href={a.href} className="flex min-h-12 items-center justify-between gap-3 text-sm"><span className="truncate text-charcoal/90">{a.text}</span><span className="shrink-0 text-xs text-charcoal/70">{when(a.at)}</span></Link></li>)}</ul>
          </section>
        )}
        <section aria-label="Transactions" className="rounded-3xl border border-plum/15 bg-white p-5" data-testid="overview-transactions">
          <h3 className="text-lg font-medium text-midnight">Transactions</h3>
          {d.orders === null ? <p className="mt-2 text-sm text-charcoal/80">Your transaction summary isn&apos;t available right now.</p>
            : d.orders.total === 0 ? <p className="mt-2 text-sm text-charcoal/80">No transactions yet.{!caps.payments ? " Online payment isn't switched on yet." : ""}</p>
            : (
              <dl className="mt-2 grid grid-cols-3 gap-2 text-center text-sm">
                <div className="rounded-xl bg-lavender/30 p-3"><dt className="text-xs text-charcoal/75">Paid</dt><dd className="text-xl font-medium text-midnight">{d.orders.paid}</dd></div>
                <div className="rounded-xl bg-lavender/30 p-3"><dt className="text-xs text-charcoal/75">Pending</dt><dd className="text-xl font-medium text-midnight">{d.orders.pending}</dd></div>
                <div className="rounded-xl bg-lavender/30 p-3"><dt className="text-xs text-charcoal/75">Test credits</dt><dd className="text-xl font-medium text-midnight">{d.orders.waived}</dd></div>
              </dl>
            )}
          <Link href="/orders" className="mt-3 inline-flex min-h-11 items-center text-sm text-plum underline-offset-4 hover:underline">Transaction History</Link>
        </section>
      </div>

      {d.usage && (
        <section aria-label="Media storage" className="rounded-3xl border border-plum/15 bg-white p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="text-lg font-medium text-midnight">Media storage</h3><p className="text-sm text-charcoal/80">{formatBytes(d.usage.used)} of {formatBytes(d.usage.quota)}</p></div>
          <div role="progressbar" aria-label="Storage used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="mt-3 h-2.5 overflow-hidden rounded-full bg-lavender/50"><div className={`h-full ${pct >= 90 ? "bg-[#9b2c3f]" : "bg-plum"}`} style={{ width: `${pct}%` }} /></div>
        </section>
      )}

      {d.recommended.length > 0 && (
        <section aria-label="Ideas for your next gift">
          <h3 className="text-lg font-medium text-midnight">Ideas for your next gift</h3>
          <ul className="mt-3 grid gap-4 sm:grid-cols-3">{d.recommended.map((t) => <li key={t.id}><Link href={`/preview/${t.slug}`} className="block overflow-hidden rounded-2xl border border-plum/15 bg-white"><Thumb template={t} sizes="(min-width:640px) 28vw, 92vw" /><span className="block px-3 py-2 text-sm font-medium text-midnight">{t.name}</span></Link></li>)}</ul>
        </section>
      )}
    </div>
  );
}
