import type { Metadata } from "next";
import Link from "next/link";
import { AccountShell } from "@/components/account/AccountShell";
export const metadata: Metadata = { title: "Help and support", robots: { index: false, follow: false } };
export default function Page() {
  const q = "text-plum underline underline-offset-4";
  return (
    <AccountShell section="help" title="Help and support">
      <div className="space-y-4 text-sm text-charcoal/85">
        <section className="rounded-3xl border border-plum/15 bg-white p-5"><h2 className="text-lg font-medium text-midnight">Common questions</h2>
          <dl className="mt-3 space-y-3">
            <div><dt className="font-medium">Can I save a gift without buying it?</dt><dd>Yes. Personalise any experience and it is saved as a draft in your account. You only need a publish credit when you publish a share link.</dd></div>
            <div><dt className="font-medium">Why can&apos;t I delete a photo, video or recording?</dt><dd>It is still used by a gift. Remove it from that gift first. If the gift is published, unpublish it first. <Link className={q} href="/account/media">Open My Media</Link>.</dd></div>
            <div><dt className="font-medium">Who can see my media?</dt><dd>Only you. A recipient sees only what you included when you published, through a short-lived private link. Anyone who can view something can in principle record or copy it, so share only with people you trust.</dd></div>
            <div><dt className="font-medium">Where are my receipts?</dt><dd>Under <Link className={q} href="/account/receipts">Receipts and invoices</Link>, once a payment has completed. Online payment isn&apos;t switched on yet.</dd></div>
          </dl>
        </section>
        <section className="rounded-3xl border border-plum/15 bg-white p-5"><h2 className="text-lg font-medium text-midnight">Contact us</h2><p className="mt-2">Use the <Link className={q} href="/contact">support form</Link>. Please don&apos;t send passwords, and don&apos;t attach private photos or recordings to an enquiry: support never needs them.</p></section>
        <section className="rounded-3xl border border-plum/15 bg-white p-5"><h2 className="text-lg font-medium text-midnight">Policies</h2><p className="mt-2"><Link className={q} href="/privacy">Privacy</Link> · <Link className={q} href="/terms">Terms</Link> · <Link className={q} href="/refunds">Refunds</Link> · <Link className={q} href="/data-deletion">Account and data deletion</Link> · <Link className={q} href="/report">Report a gift</Link></p></section>
      </div>
    </AccountShell>
  );
}
