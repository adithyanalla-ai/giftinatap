import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = { title: "Report content", alternates: { canonical: "/report" } };
export default function Page() {
  const email = siteConfig.contact.email;
  return (
    <LegalPage title="Report content">
      <p>If a gift you received contains content that is abusive, unlawful or shared without permission, you can ask for it to be reviewed.</p>
      <h2>How to report</h2>
      <p>{email ? <>Email <a className="text-plum underline" href={`mailto:${email}`}>{email}</a> with the gift link and a short description.</> : "A reporting contact has not been added yet. The business will publish it here before sharing is switched on."}</p>
      <p>Gifts can only be shared once publishing is enabled, so there is nothing to report today.</p>
    </LegalPage>
  );
}
