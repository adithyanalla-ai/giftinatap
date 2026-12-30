import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, Pending } from "@/components/LegalPage";
import { siteConfig } from "@/lib/site-config";
import { TEMPLATES } from "@/lib/templates/registry";
import { availablePacks } from "@/lib/catalog/packs";
import { availabilityNote, DELIVERY_SUMMARY } from "@/lib/catalog/availability";

const TITLE = "About Tap For Surprise";
export const metadata: Metadata = {
  title: TITLE,
  description: "What Tap For Surprise sells: personalised, interactive digital gifts delivered as private web links, with prices in INR. Business and contact information.",
  alternates: { canonical: "/about" },
  openGraph: { title: TITLE, description: "Personalised, interactive digital gifts delivered as private web links.", url: "/about" },
};

export default function Page() {
  const { email } = siteConfig.contact;
  const note = availabilityNote();
  return (
    <LegalPage title={TITLE}>
      <p>{siteConfig.name} is a website where you create a personalised, interactive digital gift for someone special. You choose an experience, add your own photographs and heartfelt messages, preview it, and share it as a private web link.</p>
      <h2>What we offer</h2>
      <ul>
        <li><Link className="text-plum underline" href="/create">{TEMPLATES.length} individual digital gifts</Link> for birthdays, love, apology, friendship, memories and weddings, each with a listed price in Indian rupees.</li>
        <li><Link className="text-plum underline" href="/packs">{availablePacks().length} Signature Gift Packs</Link>: three personalised experiences for one combined price.</li>
        <li>Digital wedding invitations with an optional RSVP.</li>
      </ul>
      <h2>What we do not offer</h2>
      <p>{DELIVERY_SUMMARY} We do not sell physical gifts and we do not ship anything.</p>
      <h2>Current availability</h2>
      <p><strong>{note.title}.</strong> {note.body}</p>
      <h2>Contact</h2>
      <p>{email ? <>Email <a className="text-plum underline" href={`mailto:${email}`}>{email}</a>, or use the <Link className="text-plum underline" href="/contact">contact form</Link>.</> : <>Use the <Link className="text-plum underline" href="/contact">contact form</Link>.</>}</p>
      <h2>Business details</h2>
      <Pending>Registered business name, registered address and any tax registration number. These will be published here once the owner supplies them.</Pending>
      <p>See also: <Link className="text-plum underline" href="/terms">Terms</Link>, <Link className="text-plum underline" href="/privacy">Privacy</Link>, <Link className="text-plum underline" href="/refunds">Refunds and cancellation</Link>, <Link className="text-plum underline" href="/digital-delivery">Digital delivery</Link>.</p>
    </LegalPage>
  );
}
