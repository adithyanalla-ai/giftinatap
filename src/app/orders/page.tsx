import type { Metadata } from "next";
import { AccountShell } from "@/components/account/AccountShell";
import { TransactionHistory } from "@/components/commerce/TransactionHistory";

export const metadata: Metadata = { title: "Transaction history", robots: { index: false, follow: false } };
export default function OrdersPage() {
  return (
    <AccountShell section="transactions" title="Transaction history" intro="Your orders, their payment status and what each one unlocked.">
      <TransactionHistory />
    </AccountShell>
  );
}
