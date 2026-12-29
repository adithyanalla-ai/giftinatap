/**
 * Browser-side payment client (no secrets). Everything that decides success happens on the server; this file only moves ids between Razorpay
 * Checkout and our API and reports honest states. The Razorpay script is loaded ONLY when a customer presses Pay, never on page load.
 */
export type PayState = "idle" | "preparing" | "opening" | "in_progress" | "verifying" | "success" | "pending" | "failed" | "cancelled" | "unavailable" | "signed_out";
export const CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js";
export const PAY_STORE = "giat:pay:";

export interface OrderInfo { orderId: string; razorpayOrderId: string; amountPaise: number; currency: "INR"; keyId: string; mode: "test" | "live"; name: string; description: string; alreadyPaid: boolean }
export type Api<T> = ({ ok: true } & T) | { ok: false; status: number; code: string; message: string };

async function call<T>(url: string, init?: RequestInit): Promise<Api<T>> {
  try {
    const r = await fetch(url, { cache: "no-store", ...init });
    const b = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    if (r.ok && b.ok) return b as unknown as Api<T>;
    return { ok: false, status: r.status, code: String(b.code ?? "error"), message: String(b.message ?? "Something went wrong. Nothing was charged.") };
  } catch { return { ok: false, status: 0, code: "network", message: "We couldn't reach the server. Check your connection. If you were charged, your order will update shortly." }; }
}
const post = (_url: string, body: unknown) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const createOrder = (productId: string) => call<Omit<OrderInfo, "ok">>("/api/orders", post("/api/orders", { productId, requestKey: crypto.randomUUID() }));
export const verifyPayment = (b: { orderId: string; razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => call<{ state: "fulfilled" | "pending" | "failed"; orderId: string }>("/api/orders/verify", post("/api/orders/verify", b));
export interface OrderStatus { order: { id: string; payment_status: string; fulfilment_state: string; refund_state: string; amount_paise: number; is_test: boolean }; entitlements: { total: number; remaining: number }; refreshed: string }
export const orderStatus = (id: string, refresh = false) => call<OrderStatus>(`/api/orders/${id}/status${refresh ? "?refresh=1" : ""}`);

let loading: Promise<void> | null = null;
/** Loads Razorpay's Checkout script once. Rejects on a blocked / failed / slow load so the page can say so instead of hanging. */
export function loadCheckout(timeoutMs = 15_000): Promise<void> {
  const w = window as unknown as { Razorpay?: unknown };
  if (w.Razorpay) return Promise.resolve();
  if (loading) return loading;
  loading = new Promise<void>((resolve, reject) => {
    const s = document.createElement("script"); s.src = CHECKOUT_SRC; s.async = true;
    const t = setTimeout(() => { s.remove(); loading = null; reject(new Error("timeout")); }, timeoutMs);
    s.onload = () => { clearTimeout(t); if (w.Razorpay) resolve(); else { loading = null; reject(new Error("missing")); } };
    s.onerror = () => { clearTimeout(t); s.remove(); loading = null; reject(new Error("blocked")); };
    document.head.appendChild(s);
  });
  return loading;
}

export interface RzpHandlerResponse { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
export interface RzpInstance { open(): void; on(ev: "payment.failed", cb: (r: { error?: { description?: string; code?: string; reason?: string } }) => void): void; close(): void }
export function openCheckout(info: OrderInfo, h: { onPaid(r: RzpHandlerResponse): void; onDismiss(): void; onFailed(msg: string): void }): RzpInstance {
  const Rz = (window as unknown as { Razorpay: new (o: Record<string, unknown>) => RzpInstance }).Razorpay;
  const rz = new Rz({
    key: info.keyId, order_id: info.razorpayOrderId, amount: info.amountPaise, currency: info.currency,
    name: info.name, description: info.description, image: `${location.origin}/brand/icon-192.png`,
    theme: { color: "#6B3657", backdrop_color: "#2a1a26" },
    retry: { enabled: true, max_count: 3 }, timeout: 900,
    modal: { confirm_close: true, escape: true, ondismiss: h.onDismiss },
    handler: h.onPaid,
  });
  rz.on("payment.failed", (r) => h.onFailed(r.error?.description ? String(r.error.description).slice(0, 140) : "The payment did not go through."));
  rz.open();
  return rz;
}
