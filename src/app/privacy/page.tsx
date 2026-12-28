import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = { title: "Privacy Policy", description: "What information Tap For Surprise collects and why, and how to ask about or delete the data connected to your account.", alternates: { canonical: "/privacy" }, openGraph: { title: "Privacy Policy", description: "What information Tap For Surprise collects and why, and how to ask about or delete the data connected to your account.", url: "/privacy" } };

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
      <h2 id="enquiries">Enquiries and Formspree</h2>
      <p>
        When you choose to send an enquiry (a contact or support request, a custom gift or wedding enquiry, a gift pack
        enquiry, a content report, or a request to be told when publishing opens), the details you type into that form are
        passed to Formspree, the provider we use to receive and forward enquiries. Those details are your name, email,
        optional phone number, your message, the gift or pack you asked about and the page you were on.
      </p>
      <p>
        Nothing is sent when you browse, preview or save a draft. Your photographs, letters and other gift content are never
        part of an enquiry. Please do not paste private letters or photographs into the message box.
      </p>
      <p>Formspree handles submissions under its own terms and privacy policy. How long enquiries are kept has not been decided by the business and will be stated here once it is.</p>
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
