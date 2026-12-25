import type { Metadata } from "next";
import { AccountShell } from "@/components/account/AccountShell";
import { AccountSettings } from "@/components/account/AccountForms";
export const metadata: Metadata = { title: "Privacy and security", robots: { index: false, follow: false } };
export default function Page() {
  return <AccountShell section="privacy" title="Privacy and security" intro="Sign-in, data on this device and account deletion."><AccountSettings section="privacy" /></AccountShell>;
}
