import type { Metadata } from "next";
import { AppShell } from "@/components/shell/AppShell";
import { AccountSettings } from "@/components/account/AccountForms";

export const metadata: Metadata = { title: "Account settings", robots: { index: false, follow: false } };
export default function Page() {
  return <AppShell current="/account/settings"><AccountSettings /></AppShell>;
}
