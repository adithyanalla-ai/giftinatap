import type { Metadata } from "next";
import { LegalPage, Pending } from "@/components/LegalPage";
import { siteConfig } from "@/lib/site-config";
import { policy } from "@/lib/policy";
import Link from "next/link";
import { ConsentSettings } from "@/components/ConsentBanner";
const TITLE = 'Cookies and analytics';
export const metadata: Metadata = { title: TITLE, description: 'What the site stores in your browser, and the optional measurement you can accept or decline.', alternates: { canonical: "/cookies" }, openGraph: { title: TITLE, description: 'What the site stores in your browser, and the optional measurement you can accept or decline.', url: "/cookies" } };

export default function Page() {
  const email = siteConfig.contact.email;
  void policy; void Link; void Pending; void email;
  return (
    <LegalPage title={TITLE}>
      <h2>Needed to work</h2>
      <p>Signing in uses a session cookie. The site also keeps small items in your browser to remember drafts, sound and volume, and your choice below.</p>
      <h2>Optional measurement</h2>
      <p>Optional, privacy-conscious measurement is <strong>off</strong> unless the business switches it on <em>and</em> you accept it. If used, it records only simple events (for example that a page or gift type was viewed) and never names, messages, photographs, e-mail addresses or private gift links. You can change your mind at any time with the buttons below.</p>
      <ConsentSettings />
      <Pending>Which analytics provider, if any, the business will use.</Pending>
    </LegalPage>
  );
}
