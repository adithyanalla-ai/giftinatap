import type { Metadata } from "next";
import { LegalPage, Pending } from "@/components/LegalPage";
import { siteConfig } from "@/lib/site-config";
import { policy } from "@/lib/policy";
import Link from "next/link";

const TITLE = 'Privacy Policy';
export const metadata: Metadata = { title: TITLE, description: 'What information Tap For Surprise collects, why, how photographs and messages are kept private, and how to ask for access or deletion.', alternates: { canonical: "/privacy" }, openGraph: { title: TITLE, description: 'What information Tap For Surprise collects, why, how photographs and messages are kept private, and how to ask for access or deletion.', url: "/privacy" } };

export default function Page() {
  const email = siteConfig.contact.email;
  void policy; void Link; void Pending; void email;
  return (
    <LegalPage title={TITLE}>
      <p>This page describes what {siteConfig.name} does with information, as the site works today. It is a working draft that the business must confirm before launch.</p>
      <h2>Information we handle</h2>
      <ul>
        <li><strong>Account:</strong> your email address and the password you choose, handled by our sign-in provider (Supabase). We never see your password in readable form.</li>
        <li><strong>Gift content:</strong> names, messages, dates, photographs and other media you add to a gift.</li>
        <li><strong>Recipient replies:</strong> when someone answers an invitation or RSVP on a published gift, the name and answer they enter are stored and shown to the gift&apos;s creator.</li>
        <li><strong>Enquiries:</strong> name, email, optional phone, message and the page you wrote from, passed to Formspree so the team can reply.</li>
        <li><strong>Service e-mails:</strong> we may send messages about your account or gifts (for example when a gift is published). Delivery is currently in a testing mode and may be switched on later.</li>
      </ul>
      <h2>Where it is kept</h2>
      <p>Account data, gifts and replies are stored in a database, and photographs and other media in private storage, both provided by Supabase. The website is hosted on Vercel. Media is not public: it is shown through short-lived private links, and a published gift shows its media only to people who have that gift&apos;s link.</p>
      <h2>Who can see your gifts</h2>
      <p>Only you and anyone you give a published gift&apos;s link to. Gift links are long, unguessable and are asked not to be indexed by search engines. Customer photographs and messages are not shown in administration screens unless needed to resolve a problem you reported.</p>
      <h2>Drafts on your device</h2>
      <p>Before you sign in, drafts are kept only in your browser. Clearing browser data removes them.</p>
      <h2 id="enquiries">Enquiries and Formspree</h2>
      <p>Details you type into an enquiry form are passed to Formspree under its own terms and privacy policy. Your gift photographs and letters are never part of an enquiry. Please do not paste private letters into the message box.</p>
      <h2>Cookies and measurement</h2>
      <p>See <Link className="text-plum underline" href="/cookies">Cookies and analytics</Link>. Optional measurement is off unless you accept it.</p>
      <h2>Your choices</h2>
      <p>You can delete your account and its gifts from Account settings (see <Link className="text-plum underline" href="/data-deletion">Account and data deletion</Link>), or write to {email}.</p>
      <h2>Details the business still has to confirm</h2>
      <Pending>Registered business name and address; data retention periods; how long enquiries are kept; any international transfer wording; a grievance contact if required.</Pending>
    </LegalPage>
  );
}
