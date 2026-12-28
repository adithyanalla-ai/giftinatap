import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = { title: "Terms of Service", description: "The terms for using the Tap For Surprise website in its current form, including the sample experiences, accounts and gift links.", alternates: { canonical: "/terms" }, openGraph: { title: "Terms of Service", description: "The terms for using the Tap For Surprise website in its current form, including the sample experiences, accounts and gift links.", url: "/terms" } };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service">
      <p>These terms describe how the {siteConfig.name} website may be used in its current form.</p>
      <h2>Sample experiences</h2>
      <p>
        The sample websites use fictional names, dates and messages for demonstration only. They are not real invitations
        or real customer stories.
      </p>
      <h2>Your content</h2>
      <p>
        You are responsible for the text and photographs you add, and for having the right to use them. Do not add
        content that is unlawful, hateful or that infringes someone else&apos;s rights.
      </p>
      <h2>Music</h2>
      <p>Background music, where offered, must be licensed or supplied by you.</p>
      <h2>Availability</h2>
      <p>
        Publishing, sharing links and payments are not available yet. Pricing and the commercial terms of purchase will be
        added here once they are decided.
      </p>
    </LegalPage>
  );
}
