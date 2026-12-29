"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { EmptyState } from "@/components/gifts/MyGifts";
import { authService } from "@/lib/auth";
import { cloudDeps } from "@/lib/cloud/client";
import { getTemplate } from "@/lib/templates/registry";
import { getPack } from "@/lib/catalog/packs";
import { orderStatus } from "@/lib/commerce/purchase";
import { RECEIPT_REASON, entitlementText, continueHref, filterTransactions, isPack, progressText, itemNames, money, quantity, receiptState, reference, refundText, statusLabel, type Transaction } from "@/lib/commerce/transactions";

const SELECT = "id, amount_paise, currency, payment_status, razorpay_payment_id, created_at, product_id, products(name, kind), order_items(product_id, unit_price_paise, products(name, kind)), entitlements(id, status, template_id, slot, pack_id, gift_id), is_test, fulfilment_state, refund_state, provider_order_state, review_reason, razorpay_order_id";

/**
 * The customer's genuine transaction history, read through their own session (row-level security: they can only ever receive their own
 * orders). With no orders it says so. Nothing is simulated: there is no payment provider connected yet, so a new account shows an empty state.
 */
export function TransactionHistory({ mode = "history" }: { mode?: "history" | "receipts" }) {
  const [rows, setRows] = useState<Transaction[] | null>(null);
  const [state, setState] = useState<"off" | "out" | "ready" | "error">("off");
  const [biz, setBiz] = useState(false);
  const [f, setF] = useState({ q: "", status: "all", from: "", to: "" });
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState<Record<string, string>>({});
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const d = cloudDeps({ storage: false });
    if (!d) return;
    fetch("/api/capabilities", { cache: "no-store" }).then((r) => r.json()).then((c: { receipts?: boolean }) => setBiz(!!c.receipts)).catch(() => {});
    authService.session().then(async (s) => {
      if (!s) return setState("out");
      const r = await d.db.from("orders").select(SELECT).eq("owner_id", s.userId).order("created_at", { ascending: false }).limit(200);
      if (r.error) return setState("error");
      setRows(r.data as unknown as Transaction[]); setState("ready");
    });
  }, [tick]);
  const check = async (id: string) => {
    setNote((n) => ({ ...n, [id]: "Checking with the payment provider…" }));
    const r = await orderStatus(id, true);
    if (!r.ok) return setNote((n) => ({ ...n, [id]: r.code === "rate_limited" ? r.message : "We couldn't check just now. Please try again in a moment." }));
    setNote((n) => ({ ...n, [id]: r.order.payment_status === "paid" ? "Payment confirmed." : "No completed payment found yet." })); setTick((x) => x + 1);
  };
  const shown = useMemo(() => filterTransactions(rows ?? [], f).filter((t) => mode === "history" || t.payment_status !== "pending" && t.payment_status !== "failed"), [rows, f, mode]);
  const here = mode === "receipts" ? "/account/receipts" : "/orders";

  if (state === "off") return <EmptyState title="Transactions aren't available right now" body="We can't reach your account at the moment. Please try again later." action={{ href: "/gifts", label: "Go to My Gifts" }} />;
  if (state === "out") return <EmptyState title="Sign in to see your transactions" body="Your history is tied to your account." action={{ href: `/account/sign-in?next=${here}`, label: "Sign in" }} />;
  if (state === "error") return <p role="alert" className="text-sm text-red-700">We couldn&apos;t load your transactions. Please try again shortly.</p>;
  if (!rows || rows.length === 0) return <EmptyState title={mode === "receipts" ? "No receipts yet" : "No transactions yet"} body={mode === "receipts" ? "Receipts for completed payments will appear here." : "Your orders will appear here."} action={{ href: "/#collection", label: "Explore gifts" }} />;

  return (
    <div>
      <form className="grid gap-3 rounded-2xl border border-plum/15 bg-white p-4 text-sm sm:grid-cols-4" role="search" aria-label="Search and filter transactions" onSubmit={(e) => e.preventDefault()}>
        <div className="sm:col-span-2"><label htmlFor="tx-q" className="mb-1 block font-medium">Search</label><input id="tx-q" type="search" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="Reference or item" className="h-11 w-full rounded-xl border border-plum/25 px-3 text-base" /></div>
        <div><label htmlFor="tx-s" className="mb-1 block font-medium">Status</label><select id="tx-s" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} className="h-11 w-full rounded-xl border border-plum/25 bg-white px-3 text-base"><option value="all">All</option><option value="paid">Paid</option><option value="pending">Pending</option><option value="failed">Failed</option><option value="refunded">Refunded</option><option value="waived">Test credit</option></select></div>
        <div className="grid grid-cols-2 gap-2"><div><label htmlFor="tx-f" className="mb-1 block font-medium">From</label><input id="tx-f" type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} className="h-11 w-full rounded-xl border border-plum/25 px-2 text-base" /></div><div><label htmlFor="tx-t" className="mb-1 block font-medium">To</label><input id="tx-t" type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} className="h-11 w-full rounded-xl border border-plum/25 px-2 text-base" /></div></div>
      </form>
      {shown.length === 0 ? <p className="mt-4 rounded-2xl border border-dashed border-plum/25 bg-white/60 p-5 text-sm text-charcoal/80">No transactions match those filters.</p> : (
        <ul className="mt-4 space-y-3" aria-label="Your transactions">
          {shown.map((t) => {
            const rc = receiptState(t, biz);
            const names = itemNames(t);
            const tpl = names.length === 0 ? "Order" : names.join(", ");
            return (
              <li key={t.id} data-testid="transaction" className="rounded-2xl border border-plum/15 bg-white p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2"><strong>{tpl}{isPack(t) ? " (gift pack)" : ""}</strong><span className="rounded-full bg-lavender/50 px-3 py-0.5 text-xs text-plum">{statusLabel(t.payment_status)}</span></div>
                <p className="mt-1 text-charcoal/80">{money(t.amount_paise, t.currency)} · {new Date(t.created_at).toLocaleDateString()} · order {reference(t.id)}{quantity(t) > 1 ? ` · ${quantity(t)} items` : ""}</p>
                {progressText(t) && <p className="mt-1 text-charcoal/80" data-testid="tx-progress">{progressText(t)}</p>}
                {t.is_test && <p className="mt-1 text-xs font-medium text-plum" data-testid="tx-test">Test mode payment: no real money, not a commercial purchase.</p>}
                {note[t.id] && <p role="status" className="mt-1 text-xs text-plum">{note[t.id]}</p>}
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <button type="button" aria-expanded={open === t.id} className="min-h-11 text-plum underline-offset-4 hover:underline" onClick={() => setOpen(open === t.id ? null : t.id)}>{open === t.id ? "Hide details" : "Order details"}</button>
                  {t.payment_status === "pending" && t.razorpay_order_id && <button type="button" onClick={() => check(t.id)} className="min-h-11 text-plum underline-offset-4 hover:underline">Check payment status</button>}
                  {t.payment_status === "pending" && continueHref(t, (id) => getPack(id)?.slug) && <Link className="inline-flex min-h-11 items-center text-plum underline-offset-4 hover:underline" href={t.products?.kind === "pack" ? `/create/pack/${getPack(t.product_id!)?.slug}/checkout` : `/create/${t.product_id}/publish`}>Pay now</Link>}
                  {t.payment_status === "paid" && t.fulfilment_state === "fulfilled" && continueHref(t, (id) => getPack(id)?.slug) && <Link className="inline-flex min-h-11 items-center text-plum underline-offset-4 hover:underline" href={continueHref(t, (id) => getPack(id)?.slug)!}>Continue creating</Link>}
                  <Link className="inline-flex min-h-11 items-center text-plum underline-offset-4 hover:underline" href="/contact">Contact support</Link>
                  {rc.available ? <a className="min-h-11 inline-flex items-center text-plum underline-offset-4 hover:underline" href={`/api/orders/${t.id}/receipt`} download>Download receipt</a> : <span className="text-xs text-charcoal/75">{RECEIPT_REASON[rc.reason]}</span>}
                </div>
                {open === t.id && (
                  <dl className="mt-2 grid gap-x-6 gap-y-1 border-t border-plum/10 pt-3 sm:grid-cols-2">
                    <div><dt className="text-charcoal/75">Order reference</dt><dd>{reference(t.id)}</dd></div>
                    <div><dt className="text-charcoal/75">Purchase date</dt><dd>{new Date(t.created_at).toLocaleString()}</dd></div>
                    <div><dt className="text-charcoal/75">Payment reference</dt><dd>{t.razorpay_payment_id ?? "None recorded"}</dd></div>
                    <div><dt className="text-charcoal/75">Total</dt><dd>{money(t.amount_paise, t.currency)}</dd></div>
                    <div><dt className="text-charcoal/75">Publish credits</dt><dd>{entitlementText(t)}</dd></div>
                    <div><dt className="text-charcoal/75">Refund</dt><dd>{refundText(t)}</dd></div>
                    {t.entitlements.length > 0 && <div className="sm:col-span-2"><dt className="text-charcoal/75">Includes</dt><dd>{t.entitlements.map((e) => `${getTemplate(e.template_id)?.name ?? e.template_id} (${e.status === "consumed" ? "used" : e.status === "revoked" ? "revoked" : "available"})`).join(", ")}</dd></div>}
                  </dl>
                )}
              </li>
            );
          })}
          <li className="text-xs text-charcoal/75"><Link href="/refunds" className="text-plum underline">Refund policy</Link></li>
        </ul>
      )}
    </div>
  );
}
