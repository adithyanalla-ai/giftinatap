"use client";

import Image from "next/image";
import { Notice } from "@/components/shell/AppShell";
import { formatInr, taxNote, type Quote } from "@/lib/pricing";
import { getTemplate } from "@/lib/templates/registry";
import type { PackMeta } from "@/lib/catalog/packs";
import type { TemplateMeta } from "@/lib/templates/types";

export type CheckoutState = "idle" | "processing" | "success" | "failed" | "unavailable";

/**
 * Pure checkout UI. It collects NO card or UPI details (Razorpay Checkout will own that surface) and it never decides
 * success: the parent passes `state`, and the real source of truth will be the verified server-side order status.
 */
export function CheckoutSummary({ template, pack, valuePaise, savingsPaise, quote, state, error, onPay, onRetry, discountCode, demo = false }: { template?: TemplateMeta; pack?: PackMeta; valuePaise?: number; savingsPaise?: number; quote: Quote; state: CheckoutState; error?: string; onPay?: () => void; onRetry?: () => void; discountCode?: string; demo?: boolean }) {
  return (
    <section aria-labelledby="co-h" className="rounded-3xl border border-plum/15 bg-white p-5 sm:p-6">
      <h2 id="co-h" className="text-2xl font-medium text-midnight">Order summary</h2>
      {demo && <div className="mt-3"><Notice tone="demo" title="Interface state preview">This shows how a state looks. No order, payment or receipt exists.</Notice></div>}
      {pack ? (
        <div className="mt-4" data-testid="checkout-pack">
          <p className="text-lg font-medium text-midnight">{pack.name}</p>
          <p className="text-sm text-charcoal/75">Signature Gift Pack · one payment for three separate gifts</p>
          <ul className="mt-3 space-y-2">
            {pack.templateIds.map((id) => { const t = getTemplate(id)!; return (
              <li key={id} className="flex items-center gap-3"><span className="relative block h-11 w-14 shrink-0 overflow-hidden rounded-lg"><Image src={t.thumbnail.src} alt="" fill sizes="56px" className="object-cover" /></span><span className="text-sm">{t.name}</span></li>
            ); })}
          </ul>
        </div>
      ) : template ? (
        <div className="mt-4 flex items-center gap-4">
          <div className="relative h-14 w-[4.5rem] shrink-0 overflow-hidden rounded-xl"><Image src={template.thumbnail.src} alt="" fill sizes="72px" className="object-cover" /></div>
          <div className="min-w-0"><p className="truncate text-lg font-medium text-midnight">{template.name}</p><p className="text-sm text-charcoal/75">{template.occasionLabel} · personalised digital gift</p></div>
        </div>
      ) : null}
      <dl className="mt-5 space-y-2 border-t border-plum/10 pt-4 text-sm">
        {quote.configured ? (
          <>
            {quote.lines!.map((l) => <div key={l.label} className="flex justify-between"><dt>{l.label}</dt><dd>{formatInr(l.paise)}</dd></div>)}
            {pack && valuePaise ? <div className="flex justify-between text-charcoal/80"><dt>Individual combined value</dt><dd><s>{formatInr(valuePaise)}</s></dd></div> : null}
            {pack && savingsPaise ? <div className="flex justify-between text-plum"><dt>Pack saving</dt><dd>{formatInr(savingsPaise)}</dd></div> : null}
            {quote.discountPaise > 0 && <div className="flex justify-between text-plum"><dt>Discount{discountCode ? ` (${discountCode})` : ""}</dt><dd>−{formatInr(quote.discountPaise)}</dd></div>}
            <div className="flex justify-between border-t border-plum/10 pt-2 text-base font-medium"><dt>Total payable</dt><dd data-testid="checkout-total">{formatInr(quote.totalPaise!)}</dd></div>
          </>
        ) : (
          <div className="flex justify-between"><dt>Price</dt><dd className="text-charcoal/80">To be confirmed by the business</dd></div>
        )}
      </dl>
      {quote.configured && <p className="mt-2 text-xs text-charcoal/75">{taxNote()}</p>}
      <div className="mt-4">
        <label htmlFor="disc" className="text-sm font-medium">Discount code</label>
        <input id="disc" disabled placeholder="Not available yet" className="mt-1 h-11 w-full rounded-xl border border-plum/15 bg-lavender/20 px-3 text-sm" />
        <p className="mt-1 text-xs text-charcoal/75">Codes are checked on the server once payments are on.</p>
      </div>

      <div className="mt-5" aria-live="polite">
        {state === "processing" && <Notice title="Processing payment">Please keep this page open. We are waiting for the server to confirm your payment.</Notice>}
        {state === "success" && <Notice title="Payment confirmed by the server">{pack ? "Your three gift entitlements are being created." : "Your gift is being published."}</Notice>}
        {state === "failed" && <Notice tone="warn" title="Payment did not go through">{error ?? "You were not charged for a failed attempt. Please try again."}</Notice>}
        {state === "unavailable" && <Notice title="Online payment is not switched on yet">Nothing will be charged and no order has been created. Your draft is safe on this device.</Notice>}
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        {state === "failed" ? (
          <button type="button" onClick={onRetry} className="btn btn-gold">Retry payment</button>
        ) : (
          <button type="button" onClick={onPay} disabled={state !== "idle"} className="btn btn-gold disabled:cursor-not-allowed disabled:opacity-50">{pack ? "Pay for pack" : "Pay and publish"}</button>
        )}
      </div>
      <p className="mt-3 text-xs text-charcoal/75">Card and UPI details are entered only in the payment provider&apos;s secure window, never on this site.</p>
    </section>
  );
}
