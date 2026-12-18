import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = { title: "Privacy Policy", alternates: { canonical: "/privacy" } };

export default function PrivacyPage() {
  const email = siteConfig.contact.email;
  return (
    <LegalPage title="Privacy Policy">
      <p>This page explains what {siteConfig.name} does with information you enter while using the site.</p>
      <h2>What stays on your device</h2>
      <p>
        When you personalise a gift, your text and chosen photographs are saved only in your own browser (local storage
        and IndexedDB) so you can come back to your draft. They are not uploaded to a server and are not visible to us.
        Clearing your browser data, or using Reset changes, removes them.
      </p>
      <h2>Photographs</h2>
      <p>
        Photographs you add are resized in your browser and kept locally. Only add photographs of people who are happy
        for them to be used in a gift.
      </p>
      <h2>Publishing and payments</h2>
      <p>
        Publishing, cloud saving and payments are not enabled yet. When they are, this policy will be updated to say what
        is stored, where, and for how long, before any data is collected.
      </p>
      <h2>Contact</h2>
      <p>{email ? `Questions about privacy can be sent to ${email}.` : "Contact details will be added here by the business."}</p>
    </LegalPage>
  );
}
