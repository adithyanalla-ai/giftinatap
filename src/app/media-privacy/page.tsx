import type { Metadata } from "next";
import { LegalPage, Pending } from "@/components/LegalPage";
import { siteConfig } from "@/lib/site-config";
import { policy } from "@/lib/policy";
import Link from "next/link";

const TITLE = 'Media privacy and ownership';
export const metadata: Metadata = { title: TITLE, description: 'How photographs, video and audio you add to a gift are stored, who can see them and who owns them.', alternates: { canonical: "/media-privacy" }, openGraph: { title: TITLE, description: 'How photographs, video and audio you add to a gift are stored, who can see them and who owns them.', url: "/media-privacy" } };

export default function Page() {
  const email = siteConfig.contact.email;
  void policy; void Link; void Pending; void email;
  return (
    <LegalPage title={TITLE}>
      <h2>Ownership</h2>
      <p>You keep ownership of the photographs, messages, video and audio you upload. You give the service permission to store and display them as part of your gift.</p>
      <h2>Storage</h2>
      <p>Media is kept in private storage. It is never listed publicly. A published gift shows its media only through temporary private links to people who have the gift&apos;s link.</p>
      <h2>Edits and published gifts</h2>
      <p>A published gift is a saved snapshot. Editing a draft does not change what recipients see until you republish.</p>
      <h2>Removal</h2>
      <p>You can remove media from a gift, delete the gift, or delete your account. Reports about content go to the <Link className="text-plum underline" href="/report">Report page</Link>.</p>
      <Pending>How long removed media and backups are kept.</Pending>
    </LegalPage>
  );
}
