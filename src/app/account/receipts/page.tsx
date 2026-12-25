import type { Metadata } from "next";
import { AccountShell } from "@/components/account/AccountShell";
import { TransactionHistory } from "@/components/commerce/TransactionHistory";
export const metadata: Metadata = { title: "Receipts and invoices", robots: { index: false, follow: false } };
export default function Page() {
  return (
    <AccountShell section="receipts" title="Receipts and invoices" intro="Receipts for completed payments.">
      <TransactionHistory mode="receipts" />
    </AccountShell>
  );
}
