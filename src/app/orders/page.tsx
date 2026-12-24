import type { Metadata } from "next";
import { AppShell } from "@/components/shell/AppShell";
import { OrdersList } from "@/components/commerce/OrdersList";

export const metadata: Metadata = { title: "Orders", robots: { index: false, follow: false } };
export default function OrdersPage() {
  return (
    <AppShell wide current="/orders">
      <h1 className="text-4xl font-medium text-midnight">Orders</h1>
      <OrdersList />
    </AppShell>
  );
}
