"use client";
import Link from "next/link";
import { useAccount } from "@/components/account/AccountProvider";
import { useDashboardData } from "@/components/account/useDashboardData";
import { Thumb } from "@/components/catalog/Thumb";
import { Icon } from "@/components/ui/Icon";

/**
 * Signed-in only, and filled in on the customer's device after sign-in, so the public HTML stays generic and cacheable: nothing about a
 * customer, recipient, photo or message is ever part of the cached page. Every figure and link comes from the customer's own data.
 */
export function HomeWelcome() {
  const { status, displayName } = useAccount();
  if (status !== "signed-in") return null;
  return <Welcome name={displayName} />;
}

function Welcome({ name }: { name: string | null }) {
  const d = useDashboardData();
  const ago = (t: number) => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  return (
    <section aria-label="Welcome back" data-testid="home-welcome" className="relative z-10 mx-auto my-3 max-w-6xl px-4 sm:my-4 sm:px-6">
      <div className="rounded-3xl border border-plum/15 bg-ivory/95 p-4 shadow-soft backdrop-blur sm:px-6 sm:py-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="min-w-0 truncate font-heading text-xl font-medium text-plum sm:text-2xl">{name ? `Welcome back, ${name}` : "Welcome back"}</h2>
          <Link href="/account/overview" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-sm font-medium text-plum underline-offset-4 hover:underline">My Account<Icon name="chevron" className="-rotate-90 h-4 w-4" /></Link>
        </div>
        {d.status === "loading" ? (
          <div aria-busy="true" aria-label="Loading your gifts" className="mt-3 h-20 animate-pulse rounded-2xl bg-lavender/30" />
        ) : d.hasAnything ? (
          <div className="mt-2 grid gap-4 md:grid-cols-[1.6fr_1fr]">
            <div>
              {d.latest && (
                <Link href={d.latest.href} data-testid="continue-draft" className="flex min-h-14 items-center gap-3 rounded-2xl bg-plum px-4 py-3 text-ivory transition-opacity hover:opacity-95">
                  <Icon name="draft" className="h-6 w-6" />
                  <span className="min-w-0 flex-1"><span className="block text-xs uppercase tracking-[0.14em] text-ivory/80">Continue your latest draft</span><span className="block truncate font-medium">{d.latest.name}</span></span>
                  <span className="hidden text-xs text-ivory/80 sm:block">{d.latest.templateName} · {ago(d.latest.at)}</span>
                </Link>
              )}
              {d.recentDrafts.length > 1 && (
                <ul className="mt-2 space-y-0.5" aria-label="Recent drafts">
                  {d.recentDrafts.slice(1, 3).map((r) => <li key={r.id}><Link href={r.href} className="flex min-h-11 items-center justify-between gap-3 rounded-xl px-3 text-sm hover:bg-lavender/40"><span className="truncate text-charcoal/90">{r.name}</span><span className="shrink-0 text-xs text-charcoal/70">{r.templateName}</span></Link></li>)}
                </ul>
              )}
              <ul className="mt-2 flex flex-wrap gap-2 text-sm" aria-label="Your gifts at a glance">
                <li><Link href="/gifts?tab=drafts" className="inline-flex min-h-11 items-center rounded-full border border-plum/20 bg-white px-4">{d.drafts} saved draft{d.drafts === 1 ? "" : "s"}</Link></li>
                {d.packs > 0 && <li><Link href="/gifts?tab=packs" className="inline-flex min-h-11 items-center rounded-full border border-plum/20 bg-white px-4">{d.packs} gift pack{d.packs === 1 ? "" : "s"}</Link></li>}
                {d.published > 0 && <li><Link href="/gifts?tab=published" className="inline-flex min-h-11 items-center rounded-full border border-plum/20 bg-white px-4">{d.published} published</Link></li>}
              </ul>
            </div>
            {d.recommended.length > 0 && (
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-plum/80">You might like</p>
                <ul className="mt-2 grid grid-cols-3 gap-2" aria-label="Recommended gifts">
                  {d.recommended.map((t) => <li key={t.id}><Link href={`/preview/${t.slug}`} className="block overflow-hidden rounded-xl border border-plum/15 bg-white"><Thumb template={t} sizes="(min-width:768px) 12vw, 30vw" /><span className="block truncate px-2 py-1.5 text-xs text-charcoal/90">{t.name}</span></Link></li>)}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-1 flex flex-wrap items-center justify-between gap-3" data-testid="home-first-gift">
            <p className="max-w-xl text-charcoal/85">Your first gift is a few taps away. Pick an experience, add your photos and words, and see it come alive.</p>
            <Link href="/#collection" className="btn btn-primary"><Icon name="sparkle" className="mr-1.5 h-4 w-4" />Create your first gift</Link>
          </div>
        )}
        {d.status === "partial" && <p role="status" className="mt-3 text-xs text-charcoal/70">Some of your account details couldn&apos;t load just now. What&apos;s on this device is shown.</p>}
      </div>
    </section>
  );
}
