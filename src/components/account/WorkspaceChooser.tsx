"use client";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Wordmark } from "@/components/ui/Wordmark";

/**
 * Shown once after a new sign-in, only to accounts the SERVER has confirmed hold the administrator role as well as the customer role.
 * The choice is a display preference: the administrator pages and APIs verify the role again on every request.
 */
export function WorkspaceChooser({ name, onCustomer, onAdmin }: { name: string | null; onCustomer: () => void; onAdmin: () => Promise<{ ok: boolean; message?: string }> }) {
  const box = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const el = box.current!;
    const focusables = () => Array.from(el.querySelectorAll<HTMLElement>("button:not([disabled])"));
    focusables()[0]?.focus();
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); onCustomer(); return; }   // the safe default
      if (e.key !== "Tab") return;
      const f = focusables(); if (!f.length) return;
      const first = f[0]!, last = f[f.length - 1]!;
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; prev?.focus?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const card = "flex flex-col rounded-3xl border border-plum/15 bg-white p-5 text-left shadow-soft";
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center overflow-y-auto bg-midnight/55 p-3 backdrop-blur-sm sm:items-center sm:p-6" data-testid="workspace-chooser">
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="ws-title" aria-describedby="ws-sub" className="my-auto w-full max-w-2xl rounded-[2rem] bg-ivory p-6 shadow-2xl motion-safe:animate-[fadeUp_.35s_ease-out] sm:p-8">
        <Wordmark href={null} className="mb-3" imgClassName="h-11" />
        <h2 id="ws-title" className="font-heading text-3xl font-medium text-plum sm:text-4xl">{name ? `Welcome back, ${name}!` : "Welcome back!"}</h2>
        <p id="ws-sub" className="mt-1.5 text-charcoal/80">How would you like to continue today?</p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <section aria-labelledby="ws-c" className={card}>
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-lavender/60 text-plum"><Icon name="gift" className="h-6 w-6" /></span>
            <h3 id="ws-c" className="mt-3 text-xl font-medium text-midnight">Customer Workspace</h3>
            <p className="mt-1 flex-1 text-sm text-charcoal/80">Create gifts, personalise memories and manage your purchases.</p>
            <button type="button" data-testid="ws-customer" onClick={onCustomer} className="btn btn-primary mt-4 w-full">Continue as Customer</button>
          </section>
          <section aria-labelledby="ws-a" className={card}>
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-peach/50 text-plum"><Icon name="admin" className="h-6 w-6" /></span>
            <h3 id="ws-a" className="mt-3 text-xl font-medium text-midnight">Administrator Workspace</h3>
            <p className="mt-1 flex-1 text-sm text-charcoal/80">Manage the platform, customers, orders and enquiries.</p>
            <button type="button" data-testid="ws-admin" disabled={busy} onClick={async () => { setBusy(true); const r = await onAdmin(); if (!r.ok) { setMsg(r.message ?? "That workspace isn't available."); setBusy(false); } }} className="btn btn-ghost mt-4 w-full">{busy ? "Opening…" : "Continue as Administrator"}</button>
          </section>
        </div>
        {msg && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{msg}</p>}
        <p className="mt-4 text-xs text-charcoal/70">You can switch any time from the account menu.</p>
      </div>
    </div>
  );
}
