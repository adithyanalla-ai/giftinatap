import type { Metadata } from "next";
import { AccountShell } from "@/components/account/AccountShell";
import { AccountSettings } from "@/components/account/AccountForms";
export const metadata: Metadata = { title: "My profile", robots: { index: false, follow: false } };
export default function Page() {
  return <AccountShell section="profile" title="My profile"><AccountSettings section="profile" /></AccountShell>;
}
