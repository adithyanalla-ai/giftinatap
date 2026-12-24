import type { Metadata } from "next";
import { AccountShell } from "@/components/account/AccountShell";
import { TransactionHistory } from "@/components/commerce/TransactionHistory";

export const metadata: Metadata = { title: "Transaction history", robots: { index: false, follow: false } };
export default function OrdersPage() {
  return (
    <AccountShell section="transactions" title="Transaction history" intro="Every purchase on your account, with its payment status and what it unlocked. Only genuine, completed records appear here.">
      <TransactionHistory />
    </AccountShell>
  );
}
