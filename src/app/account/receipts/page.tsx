import type { Metadata } from "next";
import { AccountShell } from "@/components/account/AccountShell";
import { TransactionHistory } from "@/components/commerce/TransactionHistory";
export const metadata: Metadata = { title: "Receipts and invoices", robots: { index: false, follow: false } };
export default function Page() {
  return (
    <AccountShell section="receipts" title="Receipts and invoices" intro="A receipt is available for each completed payment once the business details have been confirmed. Credits granted without payment never have one.">
      <TransactionHistory mode="receipts" />
    </AccountShell>
  );
}
