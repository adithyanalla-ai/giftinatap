import Link from "next/link";
import { formatInr } from "@/lib/pricing";
import type { OrderRecord } from "@/lib/gifts/types";

const LABEL: Record<OrderRecord["paymentStatus"], string> = { none: "No payment", pending: "Pending", paid: "Paid", failed: "Failed", refunded: "Refunded" };

/** Order history table. Rows come only from the repository; this component invents nothing. */
export function OrderTable({ orders, names }: { orders: OrderRecord[]; names: Record<string, { gift: string; template: string; published: boolean }> }) {
  return (
    <div className="overflow-x-auto rounded-3xl border border-plum/15 bg-white">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <caption className="sr-only">Order history</caption>
        <thead className="bg-lavender/30 text-xs uppercase tracking-wider text-charcoal/80"><tr>{["Gift", "Order", "Date", "Amount", "Payment", "Publishing", ""].map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-plum/10">
          {orders.map((o) => {
            const n = names[o.giftId];
            return (
              <tr key={o.id}>
                <th scope="row" className="px-4 py-3 font-medium text-midnight">{n?.gift ?? "Gift"}<span className="block text-xs font-normal text-charcoal/75">{n?.template}</span></th>
                <td className="px-4 py-3 font-mono text-xs">{o.id}</td>
                <td className="px-4 py-3">{new Date(o.createdAt).toLocaleDateString()}</td>
                <td className="px-4 py-3">{formatInr(o.amountPaise)}</td>
                <td className="px-4 py-3">{LABEL[o.paymentStatus]}</td>
                <td className="px-4 py-3">{n?.published ? "Published" : "Not published"}</td>
                <td className="px-4 py-3 text-right">{o.paymentStatus === "failed" || o.paymentStatus === "pending" ? <Link href="/gifts" className="text-plum underline">Retry payment</Link> : null}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
