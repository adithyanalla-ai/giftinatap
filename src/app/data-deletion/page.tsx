import type { Metadata } from "next";
import { LegalPage, Pending } from "@/components/LegalPage";
import { siteConfig } from "@/lib/site-config";
import { policy } from "@/lib/policy";
import Link from "next/link";

const TITLE = 'Account and data deletion';
export const metadata: Metadata = { title: TITLE, description: 'How to delete your Tap For Surprise account and the photographs, messages and gifts connected to it, and what happens to published links.', alternates: { canonical: "/data-deletion" }, openGraph: { title: TITLE, description: 'How to delete your Tap For Surprise account and the photographs, messages and gifts connected to it, and what happens to published links.', url: "/data-deletion" } };

export default function Page() {
  const email = siteConfig.contact.email;
  void policy; void Link; void Pending; void email;
  return (
    <LegalPage title={TITLE}>
      <h2>Delete your account</h2>
      <p>Signed-in customers can delete their account from <Link className="text-plum underline" href="/account/settings">Account settings</Link>. Deleting removes your account, your gifts, their uploaded media and the replies recorded on them. Published links stop working.</p>
      <h2>Drafts kept only on your device</h2>
      <p>Drafts saved in your browser can be removed from Account settings (“Remove all drafts from this browser”).</p>
      <h2>Ask us to do it</h2>
      <p>You can also write to {email} from the address on your account. We may ask you to confirm it is you.</p>
      <h2>Backups and records</h2>
      <Pending>How long backups, e-mail delivery logs and payment records are kept after deletion has not been decided. No period is promised here.</Pending>
    </LegalPage>
  );
}
