"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { EmptyState } from "@/components/gifts/MyGifts";
import { authService } from "@/lib/auth";
import { cloudDeps } from "@/lib/cloud/client";
import { unavailableCopy } from "@/lib/config";
import { getTemplate } from "@/lib/templates/registry";

interface Order { id: string; amount_paise: number; payment_status: string; created_at: string; gifts: { template_id: string; name: string } | null }
const STATUS: Record<string, string> = { none: "No payment", pending: "Payment pending", paid: "Paid", failed: "Payment failed", refunded: "Refunded", waived: "Granted without payment (test credit)" };

/** Genuine order history from the customer's own session. Nothing is invented: with no orders the list is empty and says why. */
export function OrdersList() {
  const [rows, setRows] = useState<Order[] | null>(null);
  const [state, setState] = useState<"off" | "out" | "ready" | "error">("off");
  useEffect(() => {
    const d = cloudDeps({ storage: false });
    if (!d) return;
    authService.session().then(async (s) => {
      if (!s) return setState("out");
      const r = await d.db.from("orders").select("id, amount_paise, payment_status, created_at, gifts(template_id, name)").eq("owner_id", s.userId).order("created_at", { ascending: false }).limit(100);
      if (r.error) return setState("error");
      setRows(r.data as unknown as Order[]); setState("ready");
    });
  }, []);
  if (state === "off") return <div className="mt-6"><EmptyState title="No orders" body={`You have not placed any orders. Orders, payment status and receipts will appear here after you sign in. ${unavailableCopy("payments")}`} action={{ href: "/gifts", label: "Go to My gifts" }} /></div>;
  if (state === "out") return <div className="mt-6"><EmptyState title="Sign in to see your orders" body="Your order history is tied to your account." action={{ href: "/account/sign-in?next=/orders", label: "Sign in" }} /></div>;
  if (state === "error") return <p role="alert" className="mt-6 text-sm text-red-700">We couldn&apos;t load your orders. Please try again shortly.</p>;
  if (!rows || rows.length === 0) return <div className="mt-6"><EmptyState title="No orders" body="You have not placed any orders. Online payment is not switched on yet, so there is nothing to pay for." action={{ href: "/gifts", label: "Go to My gifts" }} /></div>;
  return (
    <ul className="mt-6 space-y-3" aria-label="Your orders">
      {rows.map((o) => (
        <li key={o.id} className="rounded-2xl border border-plum/15 bg-white p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2"><strong>{o.gifts ? getTemplate(o.gifts.template_id)?.name ?? o.gifts.name : "Order"}</strong><span className="rounded-full bg-lavender/50 px-3 py-0.5 text-xs text-plum">{STATUS[o.payment_status] ?? o.payment_status}</span></div>
          <p className="mt-1 text-charcoal/80">₹{(o.amount_paise / 100).toLocaleString("en-IN")} · {new Date(o.created_at).toLocaleDateString()} · reference {o.id.slice(0, 8)}</p>
        </li>
      ))}
      <li className="text-xs text-charcoal/75"><Link href="/refunds" className="text-plum underline">Refund policy</Link></li>
    </ul>
  );
}
