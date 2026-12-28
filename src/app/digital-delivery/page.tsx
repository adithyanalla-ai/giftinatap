import type { Metadata } from "next";
import { LegalPage, Pending } from "@/components/LegalPage";
import { siteConfig } from "@/lib/site-config";
import { policy } from "@/lib/policy";
import Link from "next/link";

const TITLE = 'Digital delivery policy';
export const metadata: Metadata = { title: TITLE, description: 'How a Tap For Surprise gift is delivered: as a private web link you share yourself, not a physical product.', alternates: { canonical: "/digital-delivery" }, openGraph: { title: TITLE, description: 'How a Tap For Surprise gift is delivered: as a private web link you share yourself, not a physical product.', url: "/digital-delivery" } };

export default function Page() {
  const email = siteConfig.contact.email;
  void policy; void Link; void Pending; void email;
  return (
    <LegalPage title={TITLE}>
      <p>A {siteConfig.name} gift is a web experience. Nothing is shipped.</p>
      <h2>How delivery works</h2>
      <ul>
        <li>You build the gift in the Studio and save it to your account.</li>
        <li>When you publish, the site creates a private link. Sharing that link with the recipient is up to you.</li>
        <li>You can switch the gift off (unpublish), edit it and publish again. The link stays the same.</li>
      </ul>
      <h2>What we do not promise</h2>
      <p>We do not send the gift to the recipient for you, and no delivery time or uptime is promised in this draft.</p>
      <Pending>Whether the business will offer scheduled delivery, how long a published link stays active, and any availability commitment.</Pending>
    </LegalPage>
  );
}
