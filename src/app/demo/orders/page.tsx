import { AppShell, Notice } from "@/components/shell/AppShell";
import { OrderTable } from "@/components/commerce/Orders";
import type { OrderRecord } from "@/lib/gifts/types";

const mk = (id: string, status: OrderRecord["paymentStatus"], amount: number): OrderRecord => ({ id, giftId: "g-" + id, ownerId: "fixture", amountPaise: amount, currency: "INR", razorpayOrderId: null, razorpayPaymentId: null, paymentStatus: status, createdAt: "2026-01-15T10:00:00Z" });
export default function DemoOrders() {
  const orders = [mk("FIXTURE-1", "paid", 49900), mk("FIXTURE-2", "failed", 49900), mk("FIXTURE-3", "pending", 129900), mk("FIXTURE-4", "refunded", 49900)];
  const names = Object.fromEntries(orders.map((o, i) => [o.giftId, { gift: `Fixture gift ${i + 1}`, template: "Fixture template", published: o.paymentStatus === "paid" }]));
  return (
    <AppShell wide>
      <h1 className="text-3xl font-medium">Order history (fixtures)</h1>
      <div className="my-4"><Notice tone="demo" title="Demonstration data">These rows are test fixtures. They are not orders, payments or receipts.</Notice></div>
      <OrderTable orders={orders} names={names} />
    </AppShell>
  );
}
