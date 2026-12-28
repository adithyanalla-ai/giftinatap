import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Account and data deletion", description: "How to delete your Tap For Surprise account and the data connected to it.", alternates: { canonical: "/data-deletion" }, openGraph: { title: "Account and data deletion", description: "How to delete your Tap For Surprise account and the data connected to it.", url: "/data-deletion" } };
export default function Page() {
  return (
    <LegalPage title="Account and data deletion">
      <h2>What exists today</h2>
      <p>Everything you create is saved in your own browser. You can remove it yourself at any time from <Link className="text-plum underline" href="/account/settings">Account settings</Link> (“Remove all drafts from this device”) or by deleting a draft in <Link className="text-plum underline" href="/gifts">My gifts</Link>.</p>
      <h2>After accounts and publishing are switched on</h2>
      <p>Account deletion will remove your account and its gifts. How long backups or payment records are kept is a business and legal decision that has not been made yet, so no retention period is promised here.</p>
    </LegalPage>
  );
}
