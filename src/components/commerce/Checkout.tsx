"use client";

import Image from "next/image";
import { Notice } from "@/components/shell/AppShell";
import { formatInr, taxNote, type Quote } from "@/lib/pricing";
import { getTemplate } from "@/lib/templates/registry";
import type { PackMeta } from "@/lib/catalog/packs";
import type { TemplateMeta } from "@/lib/templates/types";
import type { PayState } from "@/lib/commerce/purchase";
import Link from "next/link";

export type CheckoutState = PayState | "processing";
export interface PayExtras { message?: string | null; testMode?: boolean; orderId?: string | null; onCheck?: () => void; next?: { href: string; label: string }; signInHref?: string }

/**
 * Pure checkout UI. It collects NO card or UPI details (Razorpay Checkout will own that surface) and it never decides
 * success: the parent passes `state`, and the real source of truth will be the verified server-side order status.
 */
export function CheckoutSummary({ template, pack, valuePaise, savingsPaise, quote, state, error, onPay, onRetry, discountCode, demo = false, extras }: { extras?: PayExtras; template?: TemplateMeta; pack?: PackMeta; valuePaise?: number; savingsPaise?: number; quote: Quote; state: CheckoutState; error?: string; onPay?: () => void; onRetry?: () => void; discountCode?: string; demo?: boolean }) {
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

      {extras?.testMode && <div className="mt-4"><Notice tone="warn" title="Test mode">Razorpay is in Test Mode here. No real money moves, and a test payment is not a commercial purchase.</Notice></div>}
      <div className="mt-5" aria-live="polite" data-testid="pay-status" data-state={state}>
        {state === "preparing" && <Notice title="Preparing your order">Setting up a secure payment. This takes a moment.</Notice>}
        {state === "opening" && <Notice title="Opening the secure payment window">Loading Razorpay Checkout…</Notice>}
        {state === "in_progress" && <Notice title="Payment in progress">Complete the payment in the secure window. If you closed it by mistake, press the button to reopen it.</Notice>}
        {(state === "processing" || state === "verifying") && <Notice title={state === "verifying" ? "Confirming your payment" : "Processing payment"}>{extras?.message ?? "Please keep this page open. We are waiting for the server to confirm your payment."}</Notice>}
        {state === "pending" && <Notice title="Payment pending confirmation">{extras?.message ?? "Your payment is being confirmed."} Nothing is lost: if you were charged, this order will complete on its own. You do not need to pay again.{extras?.onCheck && <button type="button" onClick={extras.onCheck} className="mt-2 block min-h-11 font-medium text-plum underline underline-offset-4">Check payment status</button>}</Notice>}
        {state === "success" && (
          <div className="giat-celebrate rounded-2xl border border-plum/20 bg-lavender/40 p-4" data-testid="pay-success">
            <p className="text-lg font-medium text-midnight"><span aria-hidden className="giat-spark">✦</span> Payment confirmed</p>
            <p className="mt-1 text-sm">{pack ? "Your three gift credits are ready. Each gift can be created and published separately." : "Your gift credit is ready."} A receipt will be in your orders once the business details are confirmed.</p>
            <div className="mt-3 flex flex-wrap gap-3">
              {extras?.next && <Link href={extras.next.href} className="btn btn-gold">{extras.next.label}</Link>}
              <Link href="/orders" className="btn btn-ghost">View my orders</Link>
            </div>
          </div>
        )}
        {state === "failed" && <Notice tone="warn" title="Payment did not go through">{extras?.message ?? error ?? "You were not charged for a failed attempt. Please try again."}</Notice>}
        {state === "cancelled" && <Notice title="Payment cancelled">{extras?.message ?? "You have not been charged."} You can try again whenever you are ready.</Notice>}
        {state === "signed_out" && <Notice title="Please sign in to pay">Your draft is safe. <Link className="font-medium text-plum underline underline-offset-4" href={extras?.signInHref ?? "/account/sign-in"}>Sign in</Link> and come back to this page.</Notice>}
        {state === "unavailable" && <Notice title="Online payment is not switched on yet">{extras?.message ?? "Nothing will be charged and no order has been created. Your draft is safe on this device."}</Notice>}
      </div>
      {state !== "success" && <div className="mt-4 flex flex-wrap gap-3">
        {state === "failed" || state === "cancelled" ? (
          <button type="button" onClick={onRetry ?? onPay} className="btn btn-gold">{state === "cancelled" ? "Pay now" : "Retry payment"}</button>
        ) : (
          <button type="button" onClick={onPay} disabled={!["idle", "in_progress"].includes(state)} aria-busy={["preparing", "opening", "verifying", "processing"].includes(state)} className="btn btn-gold disabled:cursor-not-allowed disabled:opacity-50">{state === "in_progress" ? "Reopen payment window" : state === "preparing" || state === "opening" ? "Please wait…" : pack ? "Pay for pack" : "Pay and publish"}</button>
        )}
      </div>}
      <p className="mt-3 text-xs text-charcoal/75">Card and UPI details are entered only in the payment provider&apos;s secure window, never on this site.</p>
    </section>
  );
}
