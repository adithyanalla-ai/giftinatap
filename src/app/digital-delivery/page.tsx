import type { Metadata } from "next";
import { LegalPage, Pending } from "@/components/LegalPage";
import { siteConfig } from "@/lib/site-config";
import { policy } from "@/lib/policy";
import Link from "next/link";
import { availabilityNote, DELIVERY_SUMMARY } from "@/lib/catalog/availability";

const TITLE = 'Digital delivery policy';
export const metadata: Metadata = { title: TITLE, description: 'How a Tap For Surprise gift is delivered: as a private web link you share yourself, not a physical product.', alternates: { canonical: "/digital-delivery" }, openGraph: { title: TITLE, description: 'How a Tap For Surprise gift is delivered: as a private web link you share yourself, not a physical product.', url: "/digital-delivery" } };

export default function Page() {
  const email = siteConfig.contact.email;
  const note = availabilityNote();
  void policy;
  return (
    <LegalPage title={TITLE}>
      <p>{siteConfig.name} sells digital gifts only. {DELIVERY_SUMMARY}</p>
      <h2>How delivery works</h2>
      <ul>
        <li>You choose a gift, preview it and personalise it in the Studio with your photographs and messages.</li>
        <li>When publishing is available and the gift is paid for, the site creates a private web link for it.</li>
        <li>You share that link with the recipient yourself, for example in a message. We do not send it for you.</li>
        <li>You can switch the gift off (unpublish), edit it and publish it again. The link stays the same.</li>
      </ul>
      <h2>Timing</h2>
      <p>The link is created by the site once you publish, so it is normally available straight away. We do not promise a delivery time or continuous availability, because it depends on your connection and on the service. Contact us if a link does not work.</p>
      <h2>No physical delivery</h2>
      <p>Nothing is posted or couriered. There is no shipping address, shipping charge or tracking number.</p>
      <h2>What works today</h2>
      <p><strong>{note.title}.</strong> {note.body}</p>
      <h2>Problems with a gift link</h2>
      <p>Write to {email ? <a className="text-plum underline" href={`mailto:${email}`}>{email}</a> : "us"} or use the <Link className="text-plum underline" href="/contact">contact form</Link>. See also the <Link className="text-plum underline" href="/refunds">refund policy</Link>.</p>
      <Pending>How long a published link stays active, and any availability commitment.</Pending>
    </LegalPage>
  );
}
