import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { EnquiryForm } from "@/components/forms/EnquiryForm";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = { title: "Report content", description: "How to report a Tap For Surprise gift link that contains content that should not be there.", alternates: { canonical: "/report" }, openGraph: { title: "Report content", description: "How to report a Tap For Surprise gift link that contains content that should not be there.", url: "/report" } };
export default function Page() {
  const email = siteConfig.contact.email;
  return (
    <LegalPage title="Report content">
      <p>If a gift you received contains content that is abusive, unlawful or shared without permission, you can ask for it to be reviewed.</p>
      <h2>How to report</h2>
      <p>{email ? <>Email <a className="text-plum underline" href={`mailto:${email}`}>{email}</a> with the gift link and a short description.</> : "A reporting contact has not been added yet. The business will publish it here before sharing is switched on."}</p>
      <p>Gifts can only be shared once publishing is enabled, so there is nothing to report today.</p>
      <h2>Send a report</h2>
      <p>You can also send a report here. Please include the gift link and what concerns you; do not paste the private content itself.</p>
      <div className="not-prose mt-4 max-w-xl rounded-3xl border border-plum/15 bg-white p-5"><EnquiryForm type="content-report" messageLabel="What would you like us to review?" submitLabel="Send report" /></div>
    </LegalPage>
  );
}
