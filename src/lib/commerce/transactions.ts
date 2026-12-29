/** Pure helpers for the customer's transaction history. No data is invented here: every value comes from the customer's own order rows. */
export type PaymentStatus = "pending" | "paid" | "failed" | "refunded" | "waived" | string;
export interface TxEntitlement { id: string; status: "unused" | "attached" | "consumed" | "revoked"; template_id: string; slot: number; pack_id: string | null; gift_id: string | null }
export interface TxItem { product_id: string; unit_price_paise: number; products: { name: string; kind: string } | null }
export interface Transaction {
  id: string; amount_paise: number; currency: string; payment_status: PaymentStatus; razorpay_payment_id: string | null; created_at: string;
  product_id: string | null; products: { name: string; kind: string } | null; order_items: TxItem[]; entitlements: TxEntitlement[];
  is_test?: boolean; fulfilment_state?: string; refund_state?: string; provider_order_state?: string; review_reason?: string | null; razorpay_order_id?: string | null;
}

export const reference = (id: string) => id.slice(0, 8).toUpperCase();
export const STATUS_LABEL: Record<string, string> = { pending: "Payment pending", paid: "Paid", failed: "Payment failed", refunded: "Refunded", waived: "Granted without payment (test credit)" };
export const statusLabel = (s: string) => STATUS_LABEL[s] ?? s;

export const itemNames = (t: Transaction): string[] => {
  const fromItems = t.order_items.map((i) => i.products?.name).filter((n): n is string => !!n);
  return fromItems.length ? fromItems : t.products?.name ? [t.products.name] : [];
};
export const isPack = (t: Transaction) => t.order_items.some((i) => i.products?.kind === "pack") || t.products?.kind === "pack";
export const quantity = (t: Transaction) => Math.max(1, t.order_items.length);

export function entitlementSummary(t: Pick<Transaction, "entitlements" | "payment_status">) {
  const e = t.entitlements;
  return { total: e.length, available: e.filter((x) => x.status === "unused" || x.status === "attached").length, used: e.filter((x) => x.status === "consumed").length, revoked: e.filter((x) => x.status === "revoked").length };
}
export const entitlementText = (t: Transaction) => {
  const s = entitlementSummary(t);
  if (!s.total) return t.payment_status === "paid" ? "Being prepared" : "None";
  return [s.available ? `${s.available} available` : "", s.used ? `${s.used} used` : "", s.revoked ? `${s.revoked} revoked` : ""].filter(Boolean).join(" · ");
};
export const refundText = (t: Pick<Transaction, "payment_status">) => (t.payment_status === "refunded" ? "Refunded" : t.payment_status === "paid" ? "No refund recorded" : "Not applicable");

/**
 * A receipt exists only for a genuinely completed payment: paid (or later refunded), a non-zero amount, and a payment reference from the
 * payment provider. Test credits, pending and failed orders never get one. The business must also have confirmed its legal details.
 */
export type ReceiptState = { available: true } | { available: false; reason: "not_completed" | "test_credit" | "no_payment_reference" | "business_unconfirmed" };
export function receiptState(t: Pick<Transaction, "payment_status" | "amount_paise" | "razorpay_payment_id">, businessConfirmed: boolean): ReceiptState {
  if (t.payment_status === "waived" || t.amount_paise === 0) return { available: false, reason: "test_credit" };
  if (t.payment_status !== "paid" && t.payment_status !== "refunded") return { available: false, reason: "not_completed" };
  if (!t.razorpay_payment_id) return { available: false, reason: "no_payment_reference" };
  if (!businessConfirmed) return { available: false, reason: "business_unconfirmed" };
  return { available: true };
}
export const RECEIPT_REASON: Record<Exclude<ReceiptState, { available: true }>["reason"], string> = {
  not_completed: "Available once the payment is completed.",
  test_credit: "No receipt: this was a credit granted without payment.",
  no_payment_reference: "No receipt yet: the payment reference hasn't been recorded.",
  business_unconfirmed: "Receipts will be available once the business details are confirmed.",
};

export interface TxFilter { q?: string; status?: string; from?: string; to?: string }
export function filterTransactions(list: Transaction[], f: TxFilter): Transaction[] {
  const q = (f.q ?? "").trim().toLowerCase();
  const from = f.from ? Date.parse(f.from) : NaN, to = f.to ? Date.parse(f.to) + 86_399_999 : NaN;
  return list.filter((t) => {
    if (f.status && f.status !== "all" && t.payment_status !== f.status) return false;
    const at = Date.parse(t.created_at);
    if (!Number.isNaN(from) && at < from) return false;
    if (!Number.isNaN(to) && at > to) return false;
    if (q) {
      const hay = [reference(t.id), t.id, t.razorpay_payment_id ?? "", ...itemNames(t)].join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
export const money = (paise: number, currency = "INR") => (currency === "INR" ? "₹" : `${currency} `) + (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0 });

/** Where the customer continues after paying: a pack goes to its workspace, a single gift to its studio. Never invents a link for an unknown product. */
export function continueHref(t: Pick<Transaction, "product_id" | "products">, packSlug?: (id: string) => string | undefined): string | null {
  if (!t.product_id) return null;
  if (t.products?.kind === "pack") { const slug = packSlug?.(t.product_id); return slug ? `/create/pack/${slug}` : null; }
  return `/create/${t.product_id}`;
}
/** A calm, honest status line for an order that is not simply "paid and ready". */
export function progressText(t: Pick<Transaction, "payment_status" | "fulfilment_state" | "refund_state" | "razorpay_order_id">): string | null {
  if (t.payment_status === "pending") return t.razorpay_order_id ? "Payment not completed. If you were charged, press Check payment status." : "Payment not started.";
  if (t.payment_status === "paid" && t.fulfilment_state && t.fulfilment_state !== "fulfilled") return t.fulfilment_state === "review" ? "Your payment is received. Our team is checking this order; you do not need to pay again." : "Your payment is received. Your gift credits are being prepared.";
  if (t.refund_state === "pending") return "A refund is being processed.";
  if (t.refund_state === "partial") return "Part of this payment has been refunded.";
  if (t.refund_state === "failed") return "A refund could not be completed. Please contact support.";
  return null;
}
