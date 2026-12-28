import type { Metadata } from "next";
import { LegalPage, Pending } from "@/components/LegalPage";
import { siteConfig } from "@/lib/site-config";
import { policy } from "@/lib/policy";
import Link from "next/link";

const TITLE = 'Refund and cancellation policy';
export const metadata: Metadata = { title: TITLE, description: 'How cancellations and refunds are handled for Tap For Surprise digital gift experiences. Online payment is not switched on yet.', alternates: { canonical: "/refunds" }, openGraph: { title: TITLE, description: 'How cancellations and refunds are handled for Tap For Surprise digital gift experiences. Online payment is not switched on yet.', url: "/refunds" } };

export default function Page() {
  const email = siteConfig.contact.email;
  void policy; void Link; void Pending; void email;
  return (
    <LegalPage title={TITLE}>
      <p>Online payment is not switched on yet, so nothing can currently be bought, cancelled or refunded on this site.</p>
      <h2>Policy</h2>
      <p>{policy.refund || <Pending>The business has not yet decided its refund and cancellation terms (whether refunds are offered, for how long after publishing, how they are paid and how long they take). They will be shown here before any payment is taken.</Pending>}</p>
      <h2>If something goes wrong</h2>
      <p>Write to {email} with the gift name and what happened.</p>
    </LegalPage>
  );
}
