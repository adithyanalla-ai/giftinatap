import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { PENDING, policy } from "@/lib/policy";
import { ContactForms } from "@/components/forms/ContactForms";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = { title: "Contact and support", description: "How to reach Tap For Surprise for questions about an experience, your account or a problem with a gift link. Send an enquiry from this page.", alternates: { canonical: "/contact" }, openGraph: { title: "Contact and support", description: "How to reach Tap For Surprise for questions about an experience, your account or a problem with a gift link. Send an enquiry from this page.", url: "/contact" } };
export default function Page() {
  const { email, phone, instagram } = siteConfig.contact;
  return (
    <LegalPage title="Contact and support">
      <h2>How to reach us</h2>
      {email || phone || instagram ? (
        <ul>
          {email && <li>Email: <a className="text-plum underline" href={`mailto:${email}`}>{email}</a></li>}
          {phone && <li>Phone: <a className="text-plum underline" href={`tel:${phone.replace(/\s/g, "")}`}>{phone}</a></li>}
          {instagram && <li><a className="text-plum underline" rel="noopener noreferrer" href={instagram}>Instagram</a></li>}
        </ul>
      ) : <p>Support contact details have not been added yet. The business will publish them here.</p>}
      <h2>Send an enquiry</h2>
      <p>Choose what you need help with. Only the details you type here are sent; your drafts and photographs stay on your device.</p>
      <div className="not-prose mt-4 max-w-xl rounded-3xl border border-plum/15 bg-white p-5"><ContactForms /></div>
      <h2>Support hours</h2>
      <p>{policy.supportHours || PENDING}</p>
    </LegalPage>
  );
}
