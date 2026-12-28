import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { PENDING, policy } from "@/lib/policy";

export const metadata: Metadata = { title: "Refund and cancellation policy", description: "How cancellations and refunds are handled for Tap For Surprise digital gift experiences.", alternates: { canonical: "/refunds" }, openGraph: { title: "Refund and cancellation policy", description: "How cancellations and refunds are handled for Tap For Surprise digital gift experiences.", url: "/refunds" } };
export default function Page() {
  return (
    <LegalPage title="Refund and cancellation policy">
      <p>Payments are not switched on yet, so nothing can currently be bought, cancelled or refunded.</p>
      <h2>Policy</h2>
      <p>{policy.refund || PENDING}</p>
      <h2>Owner decisions needed</h2>
      <ul><li>Whether refunds are offered, and for how long after publishing.</li><li>Who can cancel, and what happens to a published gift link.</li><li>How refunds are paid back and how long that takes.</li></ul>
    </LegalPage>
  );
}
