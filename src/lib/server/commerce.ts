import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { verifyPaymentSignature, verifyWebhookSignature } from "@/lib/server/payments";
import { GatewayError, type Gateway, type PaymentConfig, type RzpPayment } from "@/lib/server/razorpay";
import { TEMPLATE_PRICE_PAISE, MIN_GIFT_PAISE } from "@/lib/catalog/prices";
import { getPack } from "@/lib/catalog/packs";
import type { TemplateId } from "@/lib/templates/types";

/**
 * Commerce service: order creation, checkout verification, webhooks, reconciliation, refunds.
 * Every database change goes through the SECURITY DEFINER functions of migration 0012 (the server credential has no table write grants).
 * One function (`applyPayment`) is used by checkout verification, webhooks and reconciliation, and the database function behind it is idempotent
 * and atomic, so those three paths can run in any order, or at the same time, without double fulfilment.
 * Nothing here logs a secret, a signature, a card detail or a customer e-mail address.
 */
type Cfg = Extract<PaymentConfig, { ok: true }>;
export interface Deps { admin: SupabaseClient; gw: Gateway; cfg: Cfg }
export type Fail = { ok: false; status: number; code: string; message: string };
const fail = (status: number, code: string, message: string): Fail => ({ ok: false, status, code, message });
const log = (what: string, code?: string) => console.warn("commerce", what, code ?? "");

export interface ServerPrice { id: string; kind: "gift" | "pack"; name: string; paise: number }
/** Authoritative price from the code table (the database function re-checks it against the products table). Never from the client. */
export function serverPrice(productId: unknown): ServerPrice | null {
  if (typeof productId !== "string") return null;
  if (Object.prototype.hasOwnProperty.call(TEMPLATE_PRICE_PAISE, productId)) {
    const paise = TEMPLATE_PRICE_PAISE[productId as TemplateId];
    return paise >= MIN_GIFT_PAISE ? { id: productId, kind: "gift", name: productId, paise } : null;
  }
  const pack = getPack(productId);
  if (pack && pack.availability === "available" && pack.id === productId && pack.pricePaise >= MIN_GIFT_PAISE) return { id: pack.id, kind: "pack", name: pack.name, paise: pack.pricePaise };
  return null;
}

interface OrderRow { id: string; owner_id: string; amount_paise: number; currency: string; payment_status: string; razorpay_order_id: string | null; razorpay_payment_id: string | null; provider_order_state: string; fulfilment_state: string; is_test: boolean; product_id: string | null }
const orderCols = "id, owner_id, amount_paise, currency, payment_status, razorpay_order_id, razorpay_payment_id, provider_order_state, fulfilment_state, is_test, product_id";
const modeIsTest = (cfg: Cfg) => cfg.mode === "test";

/** Step 1: open (or reuse) the customer's order and make sure a Razorpay order exists for it. */
export async function beginCheckout(d: Deps, userId: string, productId: unknown, requestKey: string): Promise<Fail | { ok: true; orderId: string; razorpayOrderId: string; amountPaise: number; currency: "INR"; mode: "test" | "live"; keyId: string; productName: string; alreadyPaid?: boolean }> {
  const price = serverPrice(productId);
  if (!price) return fail(400, "unknown_product", "That product isn't available to buy.");
  const open = await d.admin.rpc("commerce_open_order", { p_owner: userId, p_product: price.id, p_expected_paise: price.paise, p_request_key: requestKey, p_test: modeIsTest(d.cfg) });
  if (open.error) {
    const m = open.error.message || "";
    log("open_order", open.error.code);
    if (/price mismatch|unavailable|unknown product/.test(m)) return fail(409, "product_unavailable", "This product isn't available to buy right now.");
    if (/needs review/.test(m)) return fail(409, "needs_review", "An earlier payment on this order needs to be checked by our team. Please contact support.");
    if (/request key already used/.test(m)) return fail(409, "key_reused", "Please try again.");
    return fail(503, "unavailable", "We couldn't start the payment. Nothing was charged. Please try again.");
  }
  const o = (open.data as { order_id: string; reused: boolean; razorpay_order_id: string | null; amount_paise: number; provider_order_state: string }[])[0];
  if (!o || o.amount_paise !== price.paise) return fail(503, "unavailable", "We couldn't start the payment. Nothing was charged. Please try again.");
  let rzpId = o.razorpay_order_id;

  if (rzpId) {
    // An unpaid order that already has a Razorpay order: ask Razorpay what really happened before offering another payment (never pay twice).
    try {
      const ro = await d.gw.fetchOrder(rzpId);
      if (ro.amount !== price.paise || ro.currency !== "INR") { await d.admin.rpc("commerce_flag_order", { p_order: o.order_id, p_reason: "provider_order_mismatch" }); return fail(409, "needs_review", "This order needs to be checked by our team. Please contact support."); }
      if (ro.status === "paid") {
        const r = await syncOrder(d, o.order_id, "checkout");
        if (r.ok && r.fulfilled) return { ok: true, orderId: o.order_id, razorpayOrderId: rzpId, amountPaise: price.paise, currency: "INR", mode: d.cfg.mode, keyId: d.cfg.keyId, productName: price.name, alreadyPaid: true };
        return fail(409, "payment_pending_confirmation", "Your payment was received and is being confirmed. Please check your orders in a minute. You have not been charged twice.");
      }
    } catch { return fail(503, "unavailable", "We couldn't confirm the status of your earlier attempt. Nothing new was charged. Please try again in a moment."); }
  } else {
    // No provider order yet. If an earlier attempt's outcome is unknown (timeout), look it up by receipt before creating another.
    try {
      // An unknown earlier outcome, or a second request racing the first: look for an order Razorpay already holds for this receipt before creating one.
      const found = o.provider_order_state === "ambiguous" || o.reused ? await d.gw.findOrderByReceipt(o.order_id) : null;
      const ro = found ?? (await d.gw.createOrder({ amountPaise: price.paise, receipt: o.order_id, notes: { app: "tapforsurprise", ref: o.order_id.slice(0, 8), product: price.id } }));
      rzpId = ro.id;
      if (ro.amount !== price.paise || ro.currency !== "INR") throw new GatewayError(true, null, "provider_mismatch");
      const att = await d.admin.rpc("commerce_attach_provider_order", { p_order: o.order_id, p_rzp_order: rzpId });
      if (att.error) {
        // A concurrent request attached its own Razorpay order first: use that one (ours stays unpaid and unused).
        const cur = await d.admin.from("orders").select("razorpay_order_id").eq("id", o.order_id).maybeSingle();
        const stored = (cur.data as { razorpay_order_id: string | null } | null)?.razorpay_order_id;
        if (!stored) { log("attach", att.error.code); return fail(503, "unavailable", "We couldn't start the payment. Nothing was charged. Please try again."); }
        rzpId = stored;
      }
    } catch (e) {
      const ge = e instanceof GatewayError ? e : new GatewayError(false, null, "unknown");
      await d.admin.rpc("commerce_provider_outcome", { p_order: o.order_id, p_state: ge.definite ? "failed" : "ambiguous", p_error: ge.code });
      log("provider_create", ge.code);
      return fail(503, ge.definite ? "provider_refused" : "provider_unavailable", "We couldn't start the payment. Nothing was charged. Please try again in a moment.");
    }
  }
  return { ok: true, orderId: o.order_id, razorpayOrderId: rzpId!, amountPaise: price.paise, currency: "INR", mode: d.cfg.mode, keyId: d.cfg.keyId, productName: price.name };
}

const mapStatus = (p: RzpPayment): { status: "created" | "authorized" | "captured" | "failed"; captured: boolean } => {
  if (p.status === "captured" || p.status === "refunded") return { status: "captured", captured: true };
  if (p.status === "authorized") return { status: "authorized", captured: false };
  if (p.status === "failed") return { status: "failed", captured: false };
  return { status: "created", captured: false };
};

export type ApplyResult = { ok: true; outcome: string; fulfilled: boolean } | { ok: false; reason: string };
/** The ONE place a provider payment fact is applied to our records. The payment must belong to the order's stored provider order. */
export async function applyPayment(d: Deps, order: Pick<OrderRow, "id" | "razorpay_order_id" | "is_test">, p: RzpPayment, source: "checkout" | "webhook" | "reconcile"): Promise<ApplyResult> {
  if (!order.razorpay_order_id || p.order_id !== order.razorpay_order_id) return { ok: false, reason: "order_mismatch" };
  const m = mapStatus(p);
  const r = await d.admin.rpc("commerce_apply_payment", { p_order: order.id, p_payment: p.id, p_rzp_order: order.razorpay_order_id, p_status: m.status, p_amount: p.amount, p_currency: p.currency, p_captured: m.captured && p.captured !== false, p_method: p.method ?? null, p_source: source, p_test: d.cfg.mode === "test", p_failure_code: p.error_code ?? null, p_failure_reason: p.error_description ?? null });
  if (r.error) {
    log("apply_payment", r.error.code);
    // Do not leave a captured payment silently unfulfilled: put the order in front of an administrator. (Safe: never touches a fulfilled order.)
    if (m.status === "captured") await d.admin.rpc("commerce_flag_order", { p_order: order.id, p_reason: "fulfilment_error" });
    return { ok: false, reason: /payment mode/.test(r.error.message) ? "mode_mismatch" : "apply_failed" };
  }
  const out = (r.data as { outcome: string }).outcome;
  return { ok: true, outcome: out, fulfilled: out === "fulfilled" || out === "already_fulfilled" };
}

/** Step 3: the browser reports a payment. Nothing in the browser's message is trusted except the ids, which are checked cryptographically and against Razorpay. */
export async function confirmCheckout(d: Deps, db: SupabaseClient, userId: string, a: { orderId: string; razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }): Promise<Fail | { ok: true; state: "fulfilled" | "pending" | "failed"; orderId: string }> {
  const own = await db.from("orders").select(orderCols).eq("id", a.orderId).maybeSingle();
  const order = own.data as OrderRow | null;
  if (own.error) return fail(503, "unavailable", "We couldn't check your order. Please try again.");
  if (!order || order.owner_id !== userId) return fail(404, "not_found", "We couldn't find that order in your account.");
  if (!order.razorpay_order_id || order.razorpay_order_id !== a.razorpay_order_id) return fail(400, "order_mismatch", "That payment doesn't belong to this order.");
  if (!/^pay_[A-Za-z0-9]{6,40}$/.test(a.razorpay_payment_id)) return fail(400, "bad_payment", "That payment reference isn't valid.");
  if (!verifyPaymentSignature(order.razorpay_order_id, a.razorpay_payment_id, a.razorpay_signature, d.cfg.keySecret)) return fail(400, "bad_signature", "We couldn't verify that payment. If you were charged, contact support and quote your order reference.");
  let p: RzpPayment;
  try { p = await d.gw.fetchPayment(a.razorpay_payment_id); } catch { return { ok: true, state: "pending", orderId: order.id }; } // signature is valid: keep the order, confirm shortly (webhook / refresh)
  if (p.order_id !== order.razorpay_order_id) return fail(400, "order_mismatch", "That payment doesn't belong to this order.");
  const r = await applyPayment(d, order, p, "checkout");
  if (!r.ok) return r.reason === "mode_mismatch" || r.reason === "order_mismatch" ? fail(409, "needs_review", "This payment needs to be checked by our team. Please contact support.") : { ok: true, state: "pending", orderId: order.id };
  if (r.fulfilled) return { ok: true, state: "fulfilled", orderId: order.id };
  if (r.outcome === "failed") return { ok: true, state: "failed", orderId: order.id };
  return { ok: true, state: "pending", orderId: order.id }; // authorised but not captured, or amount review
}

/** Ask Razorpay for the truth about an order's payments and apply it (used by status refresh, reconciliation and the paid-order guard). */
export async function syncOrder(d: Deps, orderId: string, source: "checkout" | "reconcile"): Promise<{ ok: true; fulfilled: boolean; payments: number } | { ok: false; reason: string }> {
  const q = await d.admin.from("orders").select(orderCols).eq("id", orderId).maybeSingle();
  const order = q.data as OrderRow | null;
  if (!order || !order.razorpay_order_id) return { ok: false, reason: "no_provider_order" };
  let list: RzpPayment[];
  try { list = await d.gw.fetchOrderPayments(order.razorpay_order_id); } catch { return { ok: false, reason: "provider_unavailable" }; }
  let fulfilled = order.fulfilment_state === "fulfilled";
  // captured payments first so an authorised/failed sibling can never block a paid order
  for (const p of [...list].sort((x, y) => Number(y.status === "captured") - Number(x.status === "captured"))) {
    const r = await applyPayment(d, order, p, source);
    if (r.ok && r.fulfilled) fulfilled = true;
  }
  return { ok: true, fulfilled, payments: list.length };
}

// ------------------------------------------------------------------ webhooks
export interface WebhookResult { status: number; body: { ok: boolean; code?: string } }
const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 24);

/**
 * Razorpay webhook. `rawBody` MUST be the exact bytes Razorpay signed. A 2xx is returned only after the event has been durably processed (or is a
 * known duplicate / deliberately ignored event); any processing failure returns 500 so Razorpay retries, and the retry is safe (idempotent).
 */
export async function handleWebhook(d: Deps, rawBody: string, signature: string | null, eventId: string | null): Promise<WebhookResult> {
  if (!signature || !verifyWebhookSignature(rawBody, signature, d.cfg.webhookSecret)) return { status: 400, body: { ok: false, code: "bad_signature" } };
  let ev: { event?: string; payload?: Record<string, { entity?: Record<string, unknown> } | undefined> };
  try { ev = JSON.parse(rawBody); } catch { return { status: 400, body: { ok: false, code: "bad_json" } }; }
  if (!ev || typeof ev.event !== "string" || !ev.payload || typeof ev.payload !== "object") return { status: 400, body: { ok: false, code: "bad_shape" } };
  const id = (eventId && /^[A-Za-z0-9_\-]{3,100}$/.test(eventId) ? eventId : null) ?? `body_${sha(rawBody)}`;
  const pay = ev.payload.payment?.entity as (RzpPayment & { id: string }) | undefined;
  const ref = ev.payload.refund?.entity as { id: string; payment_id: string; amount: number; status: string } | undefined;
  const ordEnt = ev.payload.order?.entity as { id?: string } | undefined;
  const begin = await d.admin.rpc("commerce_event_begin", { p_event_id: id, p_event: ev.event, p_payment_id: pay?.id ?? ref?.payment_id ?? null, p_order: null, p_summary: { event: ev.event, entity: pay?.id ?? ref?.id ?? ordEnt?.id ?? null } });
  if (begin.error) { log("event_begin", begin.error.code); return { status: 500, body: { ok: false, code: "unavailable" } }; }
  if (begin.data === "duplicate") return { status: 200, body: { ok: true, code: "duplicate" } };
  const finish = (st: "processed" | "ignored" | "failed", orderId: string | null, err: string | null) => d.admin.rpc("commerce_event_finish", { p_event_id: id, p_status: st, p_order: orderId, p_error: err });
  try {
    const type = ev.event;
    if (/^(payment\.(authorized|captured|failed)|order\.paid)$/.test(type)) {
      if (!pay || typeof pay.id !== "string" || typeof pay.order_id !== "string") { await finish("ignored", null, "no payment entity"); return { status: 200, body: { ok: true, code: "ignored" } }; }
      const o = await d.admin.from("orders").select(orderCols).eq("razorpay_order_id", pay.order_id).maybeSingle();
      if (o.error) throw new Error("order lookup");
      const order = o.data as OrderRow | null;
      if (!order) { await finish("ignored", null, "unknown order"); return { status: 200, body: { ok: true, code: "ignored" } }; }
      let p: RzpPayment = pay;
      if (type !== "payment.failed") p = await d.gw.fetchPayment(pay.id); // authoritative state from the API, not only the signed message
      const r = await applyPayment(d, order, p, "webhook");
      if (!r.ok) { if (r.reason === "order_mismatch" || r.reason === "mode_mismatch") { await finish("ignored", order.id, r.reason); return { status: 200, body: { ok: true, code: "ignored" } }; } throw new Error(r.reason); }
      await finish("processed", order.id, null);
      return { status: 200, body: { ok: true } };
    }
    if (/^refund\.(created|processed|failed)$/.test(type)) {
      if (!ref || typeof ref.id !== "string" || typeof ref.payment_id !== "string") { await finish("ignored", null, "no refund entity"); return { status: 200, body: { ok: true, code: "ignored" } }; }
      const r = await d.admin.rpc("commerce_apply_refund", { p_rzp_refund: ref.id, p_rzp_payment: ref.payment_id, p_status: type === "refund.processed" ? "processed" : type === "refund.failed" ? "failed" : "created", p_amount: ref.amount, p_source: "webhook" });
      if (r.error) throw new Error("refund apply");
      await finish("processed", null, null);
      return { status: 200, body: { ok: true } };
    }
    if (/^payment\.dispute\./.test(type)) {
      // Disputes are not auto-handled: the order is put in front of an administrator.
      const payId = (ev.payload.dispute?.entity as { payment_id?: string } | undefined)?.payment_id;
      if (payId) { const pr = await d.admin.from("payments").select("order_id").eq("razorpay_payment_id", payId).maybeSingle(); if (pr.data) await d.admin.rpc("commerce_flag_order", { p_order: (pr.data as { order_id: string }).order_id, p_reason: "dispute" }); }
      await finish("processed", null, null);
      return { status: 200, body: { ok: true } };
    }
    await finish("ignored", null, null);
    return { status: 200, body: { ok: true, code: "ignored" } };
  } catch (e) {
    log("webhook_failed", e instanceof GatewayError ? e.code : (e as Error).message?.slice(0, 40));
    await finish("failed", null, e instanceof GatewayError ? e.code : "processing_error");
    return { status: 500, body: { ok: false, code: "retry" } };
  }
}

// ------------------------------------------------------------------ refunds (admin only; never automatic)
export async function requestRefund(d: Deps, actorId: string, orderId: string, amountPaise: number, reason: string, requestKey: string): Promise<Fail | { ok: true; refundId: string; state: "pending" | "processed" | "requested" }> {
  const r = await d.admin.rpc("commerce_refund_request", { p_order: orderId, p_actor: actorId, p_amount: amountPaise, p_reason: reason, p_request_key: requestKey });
  if (r.error) {
    const m = r.error.message || "";
    if (/administrator only/.test(m)) return fail(403, "forbidden", "Only an administrator can refund.");
    if (/exceeds|reason|only a paid|no captured/.test(m)) return fail(409, "refund_refused", m.replace(/^.*?:\s*/, "").slice(0, 160));
    log("refund_request", r.error.code); return fail(503, "unavailable", "We couldn't record the refund. Nothing was refunded.");
  }
  const row = (r.data as { refund_id: string; razorpay_payment_id: string; amount_paise: number; reused: boolean }[])[0];
  if (!row) return fail(503, "unavailable", "We couldn't record the refund. Nothing was refunded.");
  if (row.reused) return { ok: true, refundId: row.refund_id, state: "requested" };
  try {
    const rf = await d.gw.createRefund(row.razorpay_payment_id, { amountPaise: row.amount_paise, receipt: row.refund_id.slice(0, 40), notes: { app: "tapforsurprise", refund: row.refund_id } });
    await d.admin.rpc("commerce_refund_attach", { p_refund: row.refund_id, p_rzp_refund: rf.id, p_status: rf.status === "processed" ? "processed" : "pending", p_error: null });
    return { ok: true, refundId: row.refund_id, state: rf.status === "processed" ? "processed" : "pending" };
  } catch (e) {
    const ge = e instanceof GatewayError ? e : new GatewayError(false, null, "unknown");
    if (ge.definite) { await d.admin.rpc("commerce_refund_attach", { p_refund: row.refund_id, p_rzp_refund: null, p_status: "failed", p_error: ge.code }); return fail(502, "provider_refused", "Razorpay refused the refund. Nothing was refunded."); }
    return { ok: true, refundId: row.refund_id, state: "requested" }; // outcome unknown: stays 'requested' and reconciliation looks it up; a repeat uses the same key
  }
}

// ------------------------------------------------------------------ reconciliation
export interface ReconcileReport { checked: number; fulfilled: number; stillPending: number; unreachable: number; refundsResolved: number }
export async function reconcile(d: Deps, limit = 25): Promise<ReconcileReport> {
  const c = await d.admin.rpc("commerce_reconcile_candidates", { p_older: "10 minutes", p_limit: limit });
  const rep: ReconcileReport = { checked: 0, fulfilled: 0, stillPending: 0, unreachable: 0, refundsResolved: 0 };
  for (const row of ((c.data ?? []) as { order_id: string; fulfilment_state: string }[])) {
    rep.checked++;
    const was = row.fulfilment_state === "fulfilled";
    const s = await syncOrder(d, row.order_id, "reconcile");
    if (!s.ok) rep.unreachable++; else if (s.fulfilled && !was) rep.fulfilled++; else if (!s.fulfilled) rep.stillPending++;
  }
  // refunds whose provider call had an unknown outcome
  const pend = await d.admin.from("refunds").select("id, payment_id, payments(razorpay_payment_id)").eq("status", "requested").is("razorpay_refund_id", null).lt("created_at", new Date(Date.now() - 10 * 60_000).toISOString()).limit(limit);
  for (const r of ((pend.data ?? []) as unknown as { id: string; payments: { razorpay_payment_id: string } | { razorpay_payment_id: string }[] }[])) {
    const pid = Array.isArray(r.payments) ? r.payments[0]?.razorpay_payment_id : r.payments?.razorpay_payment_id;
    if (!pid) continue;
    try {
      const found = (await d.gw.listPaymentRefunds(pid)).find((x) => x.notes && x.notes.refund === r.id);
      if (found) { await d.admin.rpc("commerce_refund_attach", { p_refund: r.id, p_rzp_refund: found.id, p_status: found.status === "processed" ? "processed" : "pending", p_error: null }); rep.refundsResolved++; }
    } catch { rep.unreachable++; }
  }
  return rep;
}
