import Link from "next/link";
import { AppHeader } from "./AppHeader";

/** Shared frame for utility screens (dashboard, account, orders, publishing). Marketing pages keep their own cinematic layout. */
export function AppShell({ children, wide = false, current }: { children: React.ReactNode; wide?: boolean; current?: string }) {
  return (
    <div className="flex min-h-screen flex-col bg-ivory">
      <AppHeader current={current} />
      <main id="main" className={`mx-auto w-full flex-1 px-4 py-8 sm:px-6 sm:py-12 ${wide ? "max-w-6xl" : "max-w-3xl"}`}>{children}</main>
      <footer className="border-t border-plum/10 py-6 text-center text-xs text-charcoal/75">
        <Link href="/privacy" className="px-3 py-2 underline-offset-4 hover:underline">Privacy</Link>
        <Link href="/terms" className="px-3 py-2 underline-offset-4 hover:underline">Terms</Link>
        <Link href="/contact" className="px-3 py-2 underline-offset-4 hover:underline">Support</Link>
      </footer>
    </div>
  );
}

/** Honest notice banner used for unavailable integrations and demo data. */
export function Notice({ tone = "info", title, children }: { tone?: "info" | "demo" | "warn"; title?: string; children: React.ReactNode }) {
  const cls = tone === "demo" ? "border-gold/60 bg-gold/10" : tone === "warn" ? "border-red-200 bg-red-50" : "border-plum/15 bg-lavender/30";
  return (
    <div role={tone === "warn" ? "alert" : "status"} className={`rounded-2xl border px-4 py-3 text-sm text-charcoal/85 ${cls}`}>
      {title && <p className="font-medium text-midnight">{title}</p>}
      <div className={title ? "mt-1" : ""}>{children}</div>
    </div>
  );
}
