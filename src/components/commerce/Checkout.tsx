"use client";

import Image from "next/image";
import { Notice } from "@/components/shell/AppShell";
import { formatInr, type Quote } from "@/lib/pricing";
import type { TemplateMeta } from "@/lib/templates/types";

export type CheckoutState = "idle" | "processing" | "success" | "failed" | "unavailable";

/**
 * Pure checkout UI. It collects NO card or UPI details (Razorpay Checkout will own that surface) and it never decides
 * success: the parent passes `state`, and the real source of truth will be the verified server-side order status.
 */
export function CheckoutSummary({ template, quote, state, error, onPay, onRetry, discountCode, demo = false }: { template: TemplateMeta; quote: Quote; state: CheckoutState; error?: string; onPay?: () => void; onRetry?: () => void; discountCode?: string; demo?: boolean }) {
  return (
    <section aria-labelledby="co-h" className="rounded-3xl border border-plum/15 bg-white p-5 sm:p-6">
      <h2 id="co-h" className="text-2xl font-medium text-midnight">Order summary</h2>
      {demo && <div className="mt-3"><Notice tone="demo" title="Interface state preview">This shows how a state looks. No order, payment or receipt exists.</Notice></div>}
      <div className="mt-4 flex items-center gap-4">
        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl" style={{ background: template.coverBg }}>
          <Image src={template.cover} alt={template.coverAlt} fill sizes="80px" className="object-contain p-1" />
        </div>
        <div className="min-w-0"><p className="truncate text-lg font-medium text-midnight">{template.name}</p><p className="text-sm text-charcoal/75">{template.occasionLabel} · personalised digital gift</p></div>
      </div>
      <dl className="mt-5 space-y-2 border-t border-plum/10 pt-4 text-sm">
        {quote.configured ? (
          <>
            {quote.lines!.map((l) => <div key={l.label} className="flex justify-between"><dt>{l.label}</dt><dd>{formatInr(l.paise)}</dd></div>)}
            {quote.discountPaise > 0 && <div className="flex justify-between text-plum"><dt>Discount{discountCode ? ` (${discountCode})` : ""}</dt><dd>−{formatInr(quote.discountPaise)}</dd></div>}
            <div className="flex justify-between border-t border-plum/10 pt-2 text-base font-medium"><dt>Total payable</dt><dd>{formatInr(quote.totalPaise!)}</dd></div>
          </>
        ) : (
          <div className="flex justify-between"><dt>Price</dt><dd className="text-charcoal/80">To be confirmed by the business</dd></div>
        )}
      </dl>
      <div className="mt-4">
        <label htmlFor="disc" className="text-sm font-medium">Discount code</label>
        <input id="disc" disabled placeholder="Not available yet" className="mt-1 h-11 w-full rounded-xl border border-plum/15 bg-lavender/20 px-3 text-sm" />
        <p className="mt-1 text-xs text-charcoal/75">Codes are checked on the server once payments are on.</p>
      </div>

      <div className="mt-5" aria-live="polite">
        {state === "processing" && <Notice title="Processing payment">Please keep this page open. We are waiting for the server to confirm your payment.</Notice>}
        {state === "success" && <Notice title="Payment confirmed by the server">Your gift is being published.</Notice>}
        {state === "failed" && <Notice tone="warn" title="Payment did not go through">{error ?? "You were not charged for a failed attempt. Please try again."}</Notice>}
        {state === "unavailable" && <Notice title="Online payment is not switched on yet">Nothing will be charged and no order has been created. Your draft is safe on this device.</Notice>}
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        {state === "failed" ? (
          <button type="button" onClick={onRetry} className="btn btn-gold">Retry payment</button>
        ) : (
          <button type="button" onClick={onPay} disabled={state !== "idle"} className="btn btn-gold disabled:cursor-not-allowed disabled:opacity-50">Pay and publish</button>
        )}
      </div>
      <p className="mt-3 text-xs text-charcoal/75">Card and UPI details are entered only in the payment provider&apos;s secure window, never on this site.</p>
    </section>
  );
}
