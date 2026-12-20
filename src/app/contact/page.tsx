import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { PENDING, policy } from "@/lib/policy";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = { title: "Contact and support", alternates: { canonical: "/contact" } };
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
      <h2>Support hours</h2>
      <p>{policy.supportHours || PENDING}</p>
    </LegalPage>
  );
}
