import type { Metadata } from "next";
import { AccountShell } from "@/components/account/AccountShell";
import { AccountSettings } from "@/components/account/AccountForms";
export const metadata: Metadata = { title: "Privacy and security", robots: { index: false, follow: false } };
export default function Page() {
  return <AccountShell section="privacy" title="Privacy and security" intro="Control sign-in, the data stored on this device, and permanent deletion of your account."><AccountSettings section="privacy" /></AccountShell>;
}
