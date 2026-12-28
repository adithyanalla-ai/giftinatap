import type { Metadata } from "next";
import { LegalPage, Pending } from "@/components/LegalPage";
import { siteConfig } from "@/lib/site-config";
import { policy } from "@/lib/policy";
import Link from "next/link";

const TITLE = 'Customer support';
export const metadata: Metadata = { title: TITLE, description: 'How to contact Tap For Surprise support and what to include in a message.', alternates: { canonical: "/support-policy" }, openGraph: { title: TITLE, description: 'How to contact Tap For Surprise support and what to include in a message.', url: "/support-policy" } };

export default function Page() {
  const email = siteConfig.contact.email;
  void policy; void Link; void Pending; void email;
  return (
    <LegalPage title={TITLE}>
      <p>Write to <a className="text-plum underline" href={`mailto:${email}`}>{email}</a> or use the <Link className="text-plum underline" href="/contact">support form</Link>. Include the gift name and the e-mail address of your account. Never send a password.</p>
      <h2>Response times and hours</h2>
      <p>{policy.supportHours || <Pending>The business has not published support hours or a response time, so none is promised.</Pending>}</p>
    </LegalPage>
  );
}
