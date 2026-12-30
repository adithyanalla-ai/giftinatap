import type { Metadata } from "next";
import { LegalPage, Pending } from "@/components/LegalPage";
import { siteConfig } from "@/lib/site-config";
import { policy } from "@/lib/policy";
import Link from "next/link";

const TITLE = 'Terms of Service';
export const metadata: Metadata = { title: TITLE, description: 'The terms for using the Tap For Surprise website in its current form, including the sample experiences, accounts and gift links.', alternates: { canonical: "/terms" }, openGraph: { title: TITLE, description: 'The terms for using the Tap For Surprise website in its current form, including the sample experiences, accounts and gift links.', url: "/terms" } };

export default function Page() {
  const email = siteConfig.contact.email;
  void policy; void Link; void Pending; void email;
  return (
    <LegalPage title={TITLE}>
      <p>These terms describe how the {siteConfig.name} website may be used in its current form. They are a working draft that the business and a legal professional must review before launch.</p>
      <h2>The service</h2>
      <p>{siteConfig.name} lets you personalise an interactive digital gift, save it to your account and, when publishing is available to you, share it through a private link.</p>
      <h2>Sample experiences</h2>
      <p>Sample experiences use fictional names, dates and messages for demonstration only. They are not real invitations or customer stories.</p>
      <h2>Your account</h2>
      <p>Keep your sign-in details private. You are responsible for activity under your account.</p>
      <h2>Your content</h2>
      <p>You keep ownership of what you upload. You confirm you have the right to use it, including the consent of people in your photographs. Do not add content that is unlawful, hateful, harassing, sexual involving minors, or that infringes someone else&apos;s rights. Content can be reported from the <Link className="text-plum underline" href="/report">Report page</Link> and may be switched off if it breaks these terms.</p>
      <h2>Photographs and videos</h2>
      <p>The service accepts photographs and short videos only. Videos you add play without sound. Add only photographs and videos you have the right to use.</p>
      <h2>Availability and payment</h2>
      <p>Online payment is not switched on yet. Publishing is available only to accounts that hold a publishing entitlement. Prices and the commercial terms of purchase will be shown before any payment is taken.</p>
      <h2>No guarantee of uninterrupted service</h2>
      <p>The service is provided as available. The business has not yet stated uptime or delivery commitments.</p>
      <h2>Details the business still has to confirm</h2>
      <Pending>Registered business name and address; governing law and courts; limitation of liability wording; content-removal timelines; the final price and purchase terms.</Pending>
    </LegalPage>
  );
}
