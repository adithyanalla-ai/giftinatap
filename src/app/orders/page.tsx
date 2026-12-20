import type { Metadata } from "next";
import { AppShell } from "@/components/shell/AppShell";
import { EmptyState } from "@/components/gifts/MyGifts";
import { unavailableCopy } from "@/lib/config";

export const metadata: Metadata = { title: "Orders", robots: { index: false, follow: false } };
export default function OrdersPage() {
  return (
    <AppShell wide current="/orders">
      <h1 className="text-4xl font-medium text-midnight">Orders</h1>
      <div className="mt-6"><EmptyState title="No orders" body={`You have not placed any orders. Orders, payment status and receipts will appear here after you sign in. ${unavailableCopy("payments")}`} action={{ href: "/gifts", label: "Go to My gifts" }} /></div>
    </AppShell>
  );
}
