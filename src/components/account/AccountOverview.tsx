"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Notice } from "@/components/shell/AppShell";
import { EmptyState } from "@/components/gifts/MyGifts";
import { authService, type Session } from "@/lib/auth";
import { cloudDeps, libraryDeps } from "@/lib/cloud/client";
import { listCloudGifts, type CloudGift } from "@/lib/cloud/gifts";
import { getUsage, type MediaUsage } from "@/lib/cloud/library";
import { publicCapabilities, unavailableCopy } from "@/lib/config";
import { formatBytes } from "@/lib/media/limits";
import { listDrafts } from "@/lib/storage/drafts";

interface Data { gifts: CloudGift[]; usage: MediaUsage | null; orders: number; credits: number }

/** Real numbers only. A card appears when its source is switched on and returned data; nothing is estimated or padded. */
export function AccountOverview() {
  const [me, setMe] = useState<Session | null | undefined>(undefined);
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState(false);
  const [local, setLocal] = useState(0);
  const caps = publicCapabilities();
  useEffect(() => {
    setLocal(listDrafts().filter((m) => m.status === "draft").length);
    const deps = cloudDeps({ storage: false });
    if (!deps) { setMe(null); return; }
    (async () => {
      const s = await authService.session(); setMe(s);
      if (!s) return;
      try {
        const lib = libraryDeps();
        const [gifts, usage, orders, credits] = await Promise.all([
          listCloudGifts(deps.db), lib ? getUsage(lib.db).catch(() => null) : Promise.resolve(null),
          deps.db.from("orders").select("id", { count: "exact", head: true }),
          deps.db.from("entitlements").select("id", { count: "exact", head: true }).in("status", ["unused", "attached"]),
        ]);
        setD({ gifts, usage, orders: orders.count ?? 0, credits: credits.count ?? 0 });
      } catch { setErr(true); }
    })();
  }, []);

  if (me === undefined && caps.auth) return <div className="h-32 animate-pulse rounded-3xl bg-lavender/30" aria-busy aria-label="Loading your account" />;
  if (!caps.auth || me === null) return (
    <div className="space-y-4">
      <Notice title={caps.auth ? "You are not signed in" : "Accounts aren't switched on yet"}>{caps.auth ? <><Link href="/account/sign-in?next=/account/overview" className="text-plum underline">Sign in</Link> to see your account.</> : unavailableCopy("auth")}</Notice>
      {local > 0 && <p className="text-sm text-charcoal/80">You have {local} draft{local === 1 ? "" : "s"} saved on this device. <Link href="/gifts" className="text-plum underline">Open My gifts</Link>.</p>}
    </div>
  );
  if (err) return <Notice title="Couldn't load your overview">Please refresh to try again.</Notice>;
  if (!d) return <div className="h-32 animate-pulse rounded-3xl bg-lavender/30" aria-busy aria-label="Loading your account" />;

  const by = (s: CloudGift["status"]) => d.gifts.filter((g) => g.status === s).length;
  const cards: { title: string; value: string; note?: string; href: string; link: string }[] = [
    { title: "Saved drafts", value: String(by("draft")), note: local ? `${local} also on this device` : undefined, href: "/gifts?tab=drafts", link: "Open drafts" },
    { title: "Published gifts", value: String(by("published")), note: by("unpublished") ? `${by("unpublished")} unpublished` : undefined, href: "/gifts?tab=published", link: "View published" },
    ...(by("archived") ? [{ title: "Archived", value: String(by("archived")), href: "/gifts?tab=archived", link: "View archive" }] : []),
    { title: "Publish credits available", value: String(d.credits), note: d.credits ? undefined : "Credits appear here after a verified purchase.", href: "/orders", link: "Transaction history" },
  ];
  if (d.usage) cards.push({ title: "My Media", value: `${d.usage.assets} item${d.usage.assets === 1 ? "" : "s"}`, note: `${formatBytes(d.usage.used)} of ${formatBytes(d.usage.quota)} used`, href: "/account/media", link: "Open My Media" });

  return (
    <div>
      <p className="text-charcoal/80">Signed in as <strong>{me?.email}</strong>.</p>
      {d.gifts.length === 0 && d.orders === 0 ? (
        <div className="mt-4"><EmptyState title="Nothing saved yet" body="Pick an experience, personalise it, and it is saved to your account automatically. You don't have to buy anything to save a draft." action={{ href: "/#collection", label: "Choose an experience" }} /></div>
      ) : (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2" aria-label="Account summary">
          {cards.map((c) => (
            <li key={c.title} className="rounded-3xl border border-plum/15 bg-white p-5 shadow-soft">
              <p className="text-sm text-charcoal/75">{c.title}</p>
              <p className="mt-1 text-3xl font-medium text-midnight">{c.value}</p>
              {c.note && <p className="mt-1 text-xs text-charcoal/75">{c.note}</p>}
              <Link href={c.href} className="mt-3 inline-flex min-h-11 items-center text-sm text-plum underline-offset-4 hover:underline">{c.link}</Link>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-6 text-sm text-charcoal/75">{d.orders === 0 ? "No purchases yet." : `${d.orders} purchase${d.orders === 1 ? "" : "s"} on this account.`} {!caps.payments && "Online payment isn't switched on yet."}</p>
    </div>
  );
}
