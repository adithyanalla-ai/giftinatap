"use client";
import { useState } from "react";

const field = "h-11 w-full rounded-xl border border-plum/20 bg-white px-3 text-sm";
/** Explicit, typed-confirmation administrator actions. Nothing is automatic; the server re-checks the administrator role and the database enforces every limit. */
export function PaymentActions({ paymentsOn }: { paymentsOn: boolean }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const post = async (url: string, body?: unknown) => {
    setBusy(true); setMsg(null);
    try { const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }); const b = await r.json().catch(() => ({})); setMsg(b.ok ? (b.report ? `Checked ${b.report.checked} order(s): ${b.report.fulfilled} fulfilled, ${b.report.stillPending} still pending, ${b.report.unreachable} could not be checked, ${b.report.refundsResolved} refund(s) resolved.` : `Done. Refund ${String(b.state)}.`) : String(b.message ?? "Refused.")); }
    catch { setMsg("Could not reach the server."); } finally { setBusy(false); }
  };
  return (
    <div className="mt-6 grid gap-4 lg:grid-cols-2">
      <section className="rounded-2xl border border-plum/15 bg-white p-4" aria-labelledby="rec-h">
        <h2 id="rec-h" className="text-lg font-medium text-midnight">Reconcile with Razorpay</h2>
        <p className="mt-1 text-sm text-charcoal/80">Asks Razorpay about unpaid orders older than 10 minutes and refunds with an unknown outcome, then applies what it finds. It never creates a payment or a refund.</p>
        <button type="button" disabled={busy} onClick={() => post("/api/admin/payments/reconcile")} className="btn btn-primary mt-3 !min-h-11 text-sm">Run reconciliation</button>
      </section>
      <form className="rounded-2xl border border-plum/15 bg-white p-4" aria-labelledby="ref-h" onSubmit={(e) => {
        e.preventDefault(); const f = new FormData(e.currentTarget);
        post("/api/admin/payments/refund", { orderId: String(f.get("order")).trim(), amountPaise: Math.round(Number(f.get("amount")) * 100), reason: String(f.get("reason")), confirm: String(f.get("confirm")), requestKey: `adm-${crypto.randomUUID()}` });
      }}>
        <h2 id="ref-h" className="text-lg font-medium text-midnight">Refund a payment</h2>
        <p className="mt-1 text-sm text-charcoal/80">Refunds are never automatic. A refund does not revoke credits or unpublish a gift: that needs an approved refund-access policy.{!paymentsOn && " Payment keys are not configured here, so this will be refused."}</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium sm:col-span-2">Order id (full)<input name="order" required pattern="[0-9a-fA-F-]{36}" className={field} /></label>
          <label className="text-sm font-medium">Amount (₹)<input name="amount" required type="number" min="1" step="0.01" className={field} /></label>
          <label className="text-sm font-medium">Type REFUND to confirm<input name="confirm" required autoComplete="off" className={field} /></label>
          <label className="text-sm font-medium sm:col-span-2">Reason (kept in the audit log)<input name="reason" required minLength={8} maxLength={300} className={field} /></label>
        </div>
        <button type="submit" disabled={busy} className="btn btn-gold mt-3 !min-h-11 text-sm">Request refund</button>
      </form>
      {msg && <p role="status" className="rounded-xl bg-lavender/40 px-4 py-3 text-sm lg:col-span-2" data-testid="pay-admin-msg">{msg}</p>}
    </div>
  );
}
