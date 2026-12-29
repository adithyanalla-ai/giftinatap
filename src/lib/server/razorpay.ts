import "server-only";
import Razorpay from "razorpay";

/**
 * Razorpay configuration guard and gateway. SERVER ONLY: the key secret and webhook secret never reach the browser, and nothing here logs a
 * secret, a signature or a payment credential.
 *
 * Safety rules enforced here (not left to deployment discipline):
 *  - payments run only when NEXT_PUBLIC_PAYMENTS_ENABLED is exactly "true";
 *  - the public key id and the server key id must be the same key, with a valid rzp_test_ / rzp_live_ prefix; the webhook secret must be set;
 *  - a LIVE key is refused outside the Vercel production environment, and even there needs RAZORPAY_LIVE_ENABLED=true (an explicit owner decision);
 *  - a TEST key on the public production site is usable only by e-mail addresses listed in RAZORPAY_TEST_TESTER_EMAILS, so an anonymous visitor can
 *    never run test payments on production, and test payments never create commercial entitlements (orders carry is_test);
 *  - the API host can be overridden only for local mock tests (test mode + localhost), never for a real deployment.
 */
export type PayMode = "test" | "live";
export type PaymentConfig =
  | { ok: true; mode: PayMode; keyId: string; keySecret: string; webhookSecret: string }
  | { ok: false; reason: "disabled" | "missing_keys" | "key_mismatch" | "bad_key" | "missing_webhook_secret" | "live_not_allowed" | "live_not_confirmed" };

const v = (env: NodeJS.ProcessEnv, k: string) => (env[k] ?? "").trim();

/** `requireEnabled=false` is for webhooks, reconciliation and refunds: they must keep working to settle money already taken even if new checkouts are switched off. */
export function paymentConfig(env: NodeJS.ProcessEnv = process.env, requireEnabled = true): PaymentConfig {
  if (requireEnabled && v(env, "NEXT_PUBLIC_PAYMENTS_ENABLED") !== "true") return { ok: false, reason: "disabled" };
  const pub = v(env, "NEXT_PUBLIC_RAZORPAY_KEY_ID"), keyId = v(env, "RAZORPAY_KEY_ID"), keySecret = v(env, "RAZORPAY_KEY_SECRET"), webhookSecret = v(env, "RAZORPAY_WEBHOOK_SECRET");
  if (!pub || !keyId || !keySecret) return { ok: false, reason: "missing_keys" };
  if (pub !== keyId) return { ok: false, reason: "key_mismatch" };
  const mode: PayMode | null = /^rzp_test_[A-Za-z0-9]{6,}$/.test(keyId) ? "test" : /^rzp_live_[A-Za-z0-9]{6,}$/.test(keyId) ? "live" : null;
  if (!mode) return { ok: false, reason: "bad_key" };
  if (!webhookSecret) return { ok: false, reason: "missing_webhook_secret" };
  if (mode === "live") {
    if (v(env, "VERCEL_ENV") !== "production") return { ok: false, reason: "live_not_allowed" };
    if (v(env, "RAZORPAY_LIVE_ENABLED") !== "true") return { ok: false, reason: "live_not_confirmed" };
  }
  return { ok: true, mode, keyId, keySecret, webhookSecret };
}

/** Is this signed-in customer allowed to start a payment in the configured mode? (Test mode on the public production site is tester-only.) */
export function mayPay(cfg: Extract<PaymentConfig, { ok: true }>, email: string | undefined, env: NodeJS.ProcessEnv = process.env): boolean {
  if (cfg.mode === "live") return true;
  if (v(env, "VERCEL_ENV") !== "production") return true;
  const allow = v(env, "RAZORPAY_TEST_TESTER_EMAILS").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return !!email && allow.includes(email.toLowerCase());
}

export const REASON_TEXT: Record<Exclude<PaymentConfig, { ok: true }>["reason"], string> = {
  disabled: "Online payment is not switched on yet. No order was created and nothing was charged.",
  missing_keys: "Online payment is not fully set up yet. No order was created and nothing was charged.",
  key_mismatch: "Online payment is not set up correctly yet. No order was created and nothing was charged.",
  bad_key: "Online payment is not set up correctly yet. No order was created and nothing was charged.",
  missing_webhook_secret: "Online payment is not fully set up yet. No order was created and nothing was charged.",
  live_not_allowed: "Online payment is not available in this environment. No order was created and nothing was charged.",
  live_not_confirmed: "Online payment is not switched on yet. No order was created and nothing was charged.",
};

export interface RzpOrder { id: string; amount: number; currency: string; receipt?: string; status?: string; amount_paid?: number; notes?: Record<string, unknown> }
export interface RzpPayment { id: string; order_id: string | null; status: string; amount: number; currency: string; captured?: boolean; method?: string; amount_refunded?: number; error_code?: string | null; error_description?: string | null }
export interface RzpRefund { id: string; payment_id: string; amount: number; status: string }

/** A provider call failed. `definite` = Razorpay answered with a 4xx (nothing was created); otherwise the outcome is unknown (timeout, network, 5xx). */
export class GatewayError extends Error {
  constructor(readonly definite: boolean, readonly status: number | null, readonly code: string) { super(`gateway ${code}`); }
}

const TIMEOUT_MS = 10_000;
function withTimeout<T>(p: Promise<T>): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([p, new Promise<never>((_, rej) => { t = setTimeout(() => rej(new GatewayError(false, null, "timeout")), TIMEOUT_MS); })]).finally(() => clearTimeout(t));
}
function classify(e: unknown): GatewayError {
  if (e instanceof GatewayError) return e;
  const o = e as { statusCode?: number; error?: { code?: string } } | null;
  const s = typeof o?.statusCode === "number" ? o.statusCode : null;
  const code = String(o?.error?.code ?? (s ? `http_${s}` : "network")).slice(0, 40);
  return new GatewayError(s !== null && s >= 400 && s < 500 && s !== 429 && s !== 408, s, code);
}

function client(cfg: Extract<PaymentConfig, { ok: true }>, env: NodeJS.ProcessEnv = process.env): Razorpay {
  const rz = new Razorpay({ key_id: cfg.keyId, key_secret: cfg.keySecret });
  const override = v(env, "RAZORPAY_API_BASE_URL");
  if (override) {
    // Local mock tests only: test mode and a loopback host. Any other value is ignored, so a mis-set variable can never redirect real traffic.
    try { const u = new URL(override); if (cfg.mode === "test" && u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname)) (rz as unknown as { api: { rq: { defaults: { baseURL: string } } } }).api.rq.defaults.baseURL = u.origin; } catch { /* ignore */ }
  }
  return rz;
}

export interface Gateway {
  createOrder(a: { amountPaise: number; receipt: string; notes: Record<string, string> }): Promise<RzpOrder>;
  fetchOrder(id: string): Promise<RzpOrder>;
  findOrderByReceipt(receipt: string): Promise<RzpOrder | null>;
  listPaymentRefunds(paymentId: string): Promise<(RzpRefund & { notes?: Record<string, unknown> })[]>;
  fetchPayment(id: string): Promise<RzpPayment>;
  fetchOrderPayments(orderId: string): Promise<RzpPayment[]>;
  createRefund(paymentId: string, a: { amountPaise: number; receipt: string; notes: Record<string, string> }): Promise<RzpRefund>;
  fetchRefund(paymentId: string, refundId: string): Promise<RzpRefund>;
}

export function gateway(cfg: Extract<PaymentConfig, { ok: true }>): Gateway {
  const rz = client(cfg);
  const run = <T>(f: () => Promise<T>) => withTimeout(f()).catch((e) => { throw classify(e); });
  return {
    createOrder: (a) => run(() => rz.orders.create({ amount: a.amountPaise, currency: "INR", receipt: a.receipt, notes: a.notes }) as unknown as Promise<RzpOrder>),
    findOrderByReceipt: (receipt) => run(async () => (((await rz.orders.all({ receipt } as never)) as unknown as { items?: RzpOrder[] }).items ?? []).find((o) => o.receipt === receipt) ?? null),
    listPaymentRefunds: (pid) => run(async () => ((await rz.payments.fetchMultipleRefund(pid)) as unknown as { items?: (RzpRefund & { notes?: Record<string, unknown> })[] }).items ?? []),
    fetchOrder: (id) => run(() => rz.orders.fetch(id) as unknown as Promise<RzpOrder>),
    fetchPayment: (id) => run(() => rz.payments.fetch(id) as unknown as Promise<RzpPayment>),
    fetchOrderPayments: (id) => run(async () => ((await rz.orders.fetchPayments(id)) as unknown as { items?: RzpPayment[] }).items ?? []),
    createRefund: (pid, a) => run(() => rz.payments.refund(pid, { amount: a.amountPaise, receipt: a.receipt, notes: a.notes }) as unknown as Promise<RzpRefund>),
    fetchRefund: (pid, rid) => run(() => rz.payments.fetchRefund(pid, rid) as unknown as Promise<RzpRefund>),
  };
}
