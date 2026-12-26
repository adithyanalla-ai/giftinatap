"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Wordmark } from "@/components/ui/Wordmark";
import { SoundToggle } from "@/components/ui/SoundToggle";
import { AccountMenu } from "@/components/account/AccountMenu";
import { useAccount } from "@/components/account/AccountProvider";

const LINKS = [
  { href: "/#collection", label: "Explore Gifts" },
  { href: "/#packs", label: "Gift Packs" },
  { href: "/#occasions", label: "Occasions" },
  { href: "/#how-it-works", label: "How It Works" },
];

export function Nav() {
  const [open, setOpen] = useState(false);
  const { status } = useAccount();
  const panelRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    const onClick = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!panelRef.current?.contains(t) && !btnRef.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onClick);
    };
  }, [open]);

  return (
    <header className="sticky top-0 z-50 border-b border-plum/10 bg-ivory/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-8">
        <Wordmark priority />

        <nav aria-label="Primary" className="hidden items-center gap-7 lg:flex">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="group relative py-2 text-[0.92rem] font-medium text-charcoal/80 transition-colors hover:text-plum"
            >
              {l.label}
              <span className="absolute inset-x-0 -bottom-0.5 h-px origin-left scale-x-0 bg-plum transition-transform duration-300 group-hover:scale-x-100" />
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-0.5 sm:gap-2">
          <SoundToggle />
          <AccountMenu />
          <Link href="/#collection" className="btn btn-primary hidden !min-h-11 !px-5 !py-2 text-sm md:inline-flex">
            Create a Gift
          </Link>
          <button
            ref={btnRef}
            type="button"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-plum transition-colors hover:bg-plum/5 lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((v) => !v)}
          >
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 8h16M4 16h16" />}
            </svg>
          </button>
        </div>
      </div>

      <div
        id="mobile-menu"
        ref={panelRef}
        hidden={!open}
        className="absolute inset-x-0 top-full border-b border-plum/10 bg-ivory px-5 pb-6 pt-2 shadow-soft lg:hidden"
      >
        <nav aria-label="Mobile">
          <ul className="flex flex-col">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  onClick={() => setOpen(false)}
                  className="flex min-h-12 items-center border-b border-plum/10 font-heading text-xl text-plum"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/#collection" onClick={() => setOpen(false)} className="btn btn-primary mt-5 w-full">
            Create a Gift
          </Link>
          {status !== "signed-in" && status !== "loading" && (
            <p className="mt-4 text-center text-sm text-charcoal/80">
              <Link href="/account/sign-in" onClick={() => setOpen(false)} className="font-medium text-plum underline-offset-4 hover:underline">Log in</Link>
              {" · "}
              <Link href="/account/sign-up" onClick={() => setOpen(false)} className="font-medium text-plum underline-offset-4 hover:underline">Create an account</Link>
            </p>
          )}
        </nav>
      </div>
    </header>
  );
}
