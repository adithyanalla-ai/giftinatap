"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useAccount } from "./AccountProvider";

const ITEMS: { href: string; label: string; icon: IconName }[] = [
  { href: "/account/overview", label: "My Account", icon: "user" },
  { href: "/gifts", label: "My Gifts", icon: "gift" },
  { href: "/gifts?tab=drafts", label: "Saved Drafts", icon: "draft" },
  { href: "/gifts?tab=packs", label: "My Gift Packs", icon: "pack" },
  { href: "/gifts?tab=published", label: "Published Gifts", icon: "globe" },
  { href: "/account/media", label: "My Media", icon: "image" },
  { href: "/orders", label: "Transaction History", icon: "receipt" },
  { href: "/account/profile", label: "Profile and Settings", icon: "settings" },
  { href: "/account/help", label: "Help and Support", icon: "help" },
];

export function Avatar({ initials, className = "h-9 w-9 text-sm" }: { initials: string | null; className?: string }) {
  return <span aria-hidden className={`inline-flex shrink-0 items-center justify-center rounded-full bg-plum font-medium text-ivory ${className}`}>{initials ?? <Icon name="user" className="h-[55%] w-[55%]" />}</span>;
}

/** Header account control: a neutral placeholder while the session loads, Log in for visitors, an accessible account menu once signed in. */
export function AccountMenu({ tone = "light" }: { tone?: "light" | "dark" }) {
  const { status, displayName, initials, isAdmin, workspace, switchWorkspace, signOut } = useAccount();
  const [wsMsg, setWsMsg] = useState("");
  const [switching, setSwitching] = useState(false);
  const path = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();
  const [search, setSearch] = useState("");
  useEffect(() => { setSearch(window.location.search); }, [path]);

  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return;
    const items = () => Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    items()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      const list = items(); const i = list.indexOf(document.activeElement as HTMLElement);
      if (e.key === "Escape") { e.preventDefault(); setOpen(false); btn.current?.focus(); }
      else if (e.key === "ArrowDown") { e.preventDefault(); list[(i + 1) % list.length]?.focus(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); list[(i - 1 + list.length) % list.length]?.focus(); }
      else if (e.key === "Home") { e.preventDefault(); list[0]?.focus(); }
      else if (e.key === "End") { e.preventDefault(); list[list.length - 1]?.focus(); }
      else if (e.key === "Tab") setOpen(false);
    };
    const onDown = (e: PointerEvent) => { const t = e.target as Node; if (!menu.current?.contains(t) && !btn.current?.contains(t)) setOpen(false); };
    document.addEventListener("keydown", onKey); document.addEventListener("pointerdown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown); };
  }, [open]);

  if (status === "loading") return <span data-testid="account-loading" aria-hidden className="inline-block h-11 w-11 animate-pulse rounded-full bg-lavender/50 sm:w-24" />;

  if (status !== "signed-in") {
    const next = path && !path.startsWith("/account/sign-") ? `?next=${encodeURIComponent(path + search)}` : "";
    return (
      <Link href={`/account/sign-in${next}`} data-testid="login-link" aria-label="Log in" className={`inline-flex h-11 items-center justify-center gap-2 rounded-full px-3 text-sm font-medium transition-colors sm:px-4 ${tone === "dark" ? "text-ivory hover:bg-ivory/10" : "text-plum hover:bg-plum/5"}`}>
        <Icon name="user" className="h-5 w-5 sm:hidden" /><span className="hidden sm:inline">Log in</span>
      </Link>
    );
  }
  const label = displayName ?? "My account";
  return (
    <div className="relative">
      <button ref={btn} type="button" data-testid="account-button" aria-haspopup="menu" aria-expanded={open} aria-controls={id} aria-label={`Account menu for ${label}`} onClick={() => setOpen((v) => !v)} className="inline-flex h-11 items-center gap-2 rounded-full pl-1 pr-1 text-sm font-medium text-plum transition-colors hover:bg-plum/5 sm:pr-3">
        <Avatar initials={initials} />
        <span className="hidden max-w-[9rem] truncate sm:inline">{label}</span>
        {isAdmin && <span data-testid="workspace-pill" className={`hidden rounded-full px-2 py-0.5 text-[11px] font-medium sm:inline ${workspace === "admin" ? "bg-plum text-ivory" : "bg-peach/50 text-midnight"}`}>{workspace === "admin" ? "Admin" : "Customer"}</span>}
        <Icon name="chevron" className={`hidden h-4 w-4 transition-transform motion-reduce:transition-none sm:block ${open ? "rotate-180" : ""}`} />
      </button>
      <div id={id} ref={menu} role="menu" aria-label="Account" hidden={!open} data-testid="account-menu" className="fixed inset-x-3 top-[4.25rem] z-[60] max-h-[calc(100dvh-5.5rem)] overflow-y-auto origin-top-right rounded-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-72 border border-plum/15 bg-ivory p-2 shadow-soft">
        <p className="flex items-center gap-3 px-3 py-2"><Avatar initials={initials} className="h-10 w-10" /><span className="min-w-0"><span className="block truncate text-sm font-medium text-midnight">{label}</span><span className="block text-xs text-charcoal/70" data-testid="workspace-label">{isAdmin ? (workspace === "admin" ? "Administrator workspace" : "Customer workspace") : "Your private gifting space"}</span></span></p>
        <hr className="my-1 border-plum/10" />
        {isAdmin && workspace === "admin" ? (
          <Link href="/admin/overview" role="menuitem" tabIndex={-1} className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-charcoal hover:bg-lavender/40 focus:bg-lavender/40 focus:outline-none"><Icon name="admin" className="h-[18px] w-[18px] text-plum" />Admin Dashboard</Link>
        ) : ITEMS.map((it) => (
          <Link key={it.href} href={it.href} role="menuitem" tabIndex={-1} className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-charcoal hover:bg-lavender/40 focus:bg-lavender/40 focus:outline-none"><Icon name={it.icon} className="h-[18px] w-[18px] text-plum" />{it.label}</Link>
        ))}
        {isAdmin && (
          <>
            <hr className="my-1 border-plum/10" />
            <button type="button" role="menuitem" tabIndex={-1} data-testid="switch-workspace" disabled={switching} onClick={async () => { setSwitching(true); setWsMsg(""); const r = await switchWorkspace(workspace === "admin" ? "customer" : "admin"); if (!r.ok) { setWsMsg(r.message ?? ""); setSwitching(false); } }} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-charcoal hover:bg-lavender/40 focus:bg-lavender/40 focus:outline-none"><Icon name={workspace === "admin" ? "gift" : "admin"} className="h-[18px] w-[18px] text-plum" />{switching ? "Switching…" : workspace === "admin" ? "Switch to Customer" : "Switch to Administrator"}</button>
          </>
        )}
        {wsMsg && <p role="alert" data-testid="switch-denied" className="px-3 pb-2 pt-1 text-xs text-red-700">{wsMsg}</p>}
        <hr className="my-1 border-plum/10" />
        <button type="button" role="menuitem" tabIndex={-1} disabled={busy} onClick={() => { setBusy(true); void signOut(); }} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-[#9b2c3f] hover:bg-lavender/40 focus:bg-lavender/40 focus:outline-none"><Icon name="logout" className="h-[18px] w-[18px]" />{busy ? "Signing out…" : "Sign Out"}</button>
      </div>
    </div>
  );
}
