import type { Metadata } from "next";
import { AccountShell } from "@/components/account/AccountShell";
import { AccountOverview } from "@/components/account/AccountOverview";
export const metadata: Metadata = { title: "Account overview", robots: { index: false, follow: false } };
export default function Page() {
  return <AccountShell section="overview" title="Account overview"><AccountOverview /></AccountShell>;
}
