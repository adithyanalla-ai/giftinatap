"use client";
import { ViewerReady } from "@/components/account/AccountProvider";

import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { CheckoutSummary } from "@/components/commerce/Checkout";
import { AppShell, Notice } from "@/components/shell/AppShell";
import { paymentsTestMode, publicCapabilities } from "@/lib/config";
import { usePurchase } from "@/components/commerce/usePurchase";
import { getPack } from "@/lib/catalog/packs";
import { quoteForProduct } from "@/lib/pricing";

/**
 * Pack checkout INTERFACE. It never takes payment: with payments unconfigured it says so plainly.
 * When Razorpay is connected, the server (not this page) creates the order from the catalog price and, after a verified
 * payment, creates exactly three gift entitlements for the signed-in customer.
 */
function Inner({ packId }: { packId: string }) {
  const params = useSearchParams();
  const pack = getPack(packId)!;
  const q = quoteForProduct({ type: "pack", id: pack.id })!;
  const caps = publicCapabilities();
  const buy = usePurchase(pack.id, caps.payments);
  const back = `/create/pack/${pack.slug}${params.get("p") ? `?p=${params.get("p")}` : ""}`;
  return (
    <AppShell>
      <Link href={back} className="text-sm text-plum underline-offset-4 hover:underline">← Back to pack workspace</Link>
      <h1 className="mt-3 text-4xl font-medium text-midnight">Gift pack checkout</h1>
      <div className="mt-5 space-y-3">
        <Notice title={caps.payments ? "Payments are configured" : "Online payment is not switched on yet"}>
          {caps.payments ? "Your payment is confirmed by the server before anything is unlocked." : "Nothing will be charged and no order or entitlement exists. Your pack draft stays on this device."}
        </Notice>
        <CheckoutSummary pack={pack} quote={q} valuePaise={q.valuePaise} savingsPaise={q.savingsPaise} state={caps.payments ? buy.state : "unavailable"} onPay={buy.pay} onRetry={buy.pay} extras={{ message: buy.message, testMode: caps.payments && paymentsTestMode(), orderId: buy.orderId, onCheck: buy.check, next: { href: `/create/pack/${pack.slug}`, label: "Create my gifts" }, signInHref: `/account/sign-in?next=/create/pack/${pack.slug}/checkout` }} />
        <p className="text-xs text-charcoal/75">After a verified payment, each of the three gifts receives its own entitlement and can be published separately. Entitlements are created by the server, never by this page.</p>
      </div>
    </AppShell>
  );
}
function PackCheckoutInner({ packId }: { packId: string }) { return <Suspense fallback={<AppShell><div className="h-40 animate-pulse rounded-2xl bg-lavender/30" aria-busy /></AppShell>}><Inner packId={packId} /></Suspense>; }

/** Waits until it is known whose browser drafts may be opened, so another account's drafts are never flashed or loaded. */
export function PackCheckout(props: Parameters<typeof PackCheckoutInner>[0]) { return <ViewerReady><PackCheckoutInner {...props} /></ViewerReady>; }
