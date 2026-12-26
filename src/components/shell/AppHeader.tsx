"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AccountMenu } from "@/components/account/AccountMenu";
import { useAccount } from "@/components/account/AccountProvider";
import { Icon } from "@/components/ui/Icon";
import { Wordmark } from "@/components/ui/Wordmark";

const PUBLIC_LINKS = [
  { href: "/#collection", label: "Explore Gifts" },
  { href: "/#packs", label: "Gift Packs" },
  { href: "/#occasions", label: "Occasions" },
  { href: "/#how-it-works", label: "How It Works" },
];

/** Header for utility screens (account, orders, publishing, legal). Same account control and links as the homepage, so state is consistent everywhere. */
export function AppHeader({ current }: { current?: string }) {
  const { status } = useAccount();
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    const d = (e: PointerEvent) => { const t = e.target as Node; if (!panel.current?.contains(t) && !btn.current?.contains(t)) setOpen(false); };
    document.addEventListener("keydown", k); document.addEventListener("pointerdown", d);
    return () => { document.removeEventListener("keydown", k); document.removeEventListener("pointerdown", d); };
  }, [open]);
  const links = status === "signed-in" ? [...PUBLIC_LINKS.slice(0, 2), { href: "/gifts", label: "My Gifts" }] : PUBLIC_LINKS;
  return (
    <header className="sticky top-0 z-50 border-b border-plum/10 bg-ivory/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Wordmark />
        <nav aria-label="Main" className="hidden items-center gap-1 text-sm md:flex">
          {links.map((n) => (
            <Link key={n.href} href={n.href} aria-current={current === n.href ? "page" : undefined} className={`inline-flex min-h-11 items-center rounded-full px-3 transition-colors hover:bg-lavender/40 ${current === n.href ? "font-medium text-plum" : "text-charcoal/85"}`}>{n.label}</Link>
          ))}
        </nav>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <Link href="/#collection" className="btn btn-primary hidden !min-h-11 !px-5 !py-2 text-sm sm:inline-flex">Create a Gift</Link>
          <AccountMenu />
          <button ref={btn} type="button" aria-expanded={open} aria-controls="app-mobile-menu" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen((v) => !v)} className="inline-flex h-11 w-11 items-center justify-center rounded-full text-plum transition-colors hover:bg-plum/5 md:hidden"><Icon name={open ? "close" : "menu"} className="h-6 w-6" /></button>
        </div>
      </div>
      <div id="app-mobile-menu" ref={panel} hidden={!open} className="absolute inset-x-0 top-full border-b border-plum/10 bg-ivory px-4 pb-5 pt-1 shadow-soft md:hidden">
        <nav aria-label="Mobile">
          <ul>{links.map((l) => <li key={l.href}><Link href={l.href} onClick={() => setOpen(false)} className="flex min-h-12 items-center border-b border-plum/10 font-heading text-xl text-plum">{l.label}</Link></li>)}</ul>
          <Link href="/#collection" onClick={() => setOpen(false)} className="btn btn-primary mt-4 w-full">Create a Gift</Link>
        </nav>
      </div>
    </header>
  );
}
