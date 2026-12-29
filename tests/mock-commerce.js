/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * LOCAL MOCK of the V6.0 commerce database functions (migration 0012), for BROWSER tests only. It is a compact in-memory port, not the database:
 * the real SQL is exercised by tests/db/v60.local.mjs and tests/unit/v60-commerce.test.ts. Evidence class: mock integration.
 */
const fs = require("fs");
const path = require("path");
const packsSrc = fs.readFileSync(path.join(__dirname, "../src/lib/catalog/packs.ts"), "utf8");
const PACK_TEMPLATES = {};
for (const m of packsSrc.matchAll(/id: "([a-z-]+-pack)"[\s\S]*?templateIds: \[([^\]]*)\]/g)) PACK_TEMPLATES[m[1]] = [...m[2].matchAll(/"([a-z-]+)"/g)].map((x) => x[1]);

module.exports = function commerce(fn, b, T, h) {
  T.payments = T.payments || []; T.refunds = T.refunds || []; T.payment_events = T.payment_events || [];
  const ord = (id) => T.orders.find((o) => o.id === id);
  const OPEN = ["creating", "created", "ambiguous"];
  const bad = (m) => h.send(h.res, 400, { code: "P0001", message: m });
  const ok = (v) => h.send(h.res, 200, v === undefined ? null : v);
  if (fn === "commerce_open_order") {
    let o = T.orders.find((x) => x.owner_id === b.p_owner && x.product_id === b.p_product && x.payment_status === "pending" && OPEN.includes(x.provider_order_state));
    if (o) return ok([{ order_id: o.id, reused: true, amount_paise: o.amount_paise, razorpay_order_id: o.razorpay_order_id, provider_order_state: o.provider_order_state }]);
    o = { id: h.uid(), owner_id: b.p_owner, product_id: b.p_product, amount_paise: b.p_expected_paise, currency: "INR", payment_status: "pending", provider_order_state: "creating", fulfilment_state: "none", refund_state: "none", is_test: !!b.p_test, razorpay_order_id: null, razorpay_payment_id: null, review_reason: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), products: { name: b.p_product, kind: /-pack$/.test(b.p_product) ? "pack" : "gift" }, order_items: [], entitlements: [] };
    T.orders.push(o);
    return ok([{ order_id: o.id, reused: false, amount_paise: o.amount_paise, razorpay_order_id: null, provider_order_state: "creating" }]);
  }
  if (fn === "commerce_attach_provider_order") { const o = ord(b.p_order); if (!o) return bad("order not found"); if (o.razorpay_order_id && o.razorpay_order_id !== b.p_rzp_order) return bad("order already has a different provider order"); o.razorpay_order_id = b.p_rzp_order; o.provider_order_state = "created"; return ok(null); }
  if (fn === "commerce_provider_outcome") { const o = ord(b.p_order); if (o && !o.razorpay_order_id) o.provider_order_state = b.p_state; return ok(null); }
  if (fn === "commerce_flag_order") { const o = ord(b.p_order); if (o) { if (o.fulfilment_state !== "fulfilled") o.fulfilment_state = "review"; o.review_reason = b.p_reason; } return ok(null); }
  if (fn === "commerce_event_begin") {
    const e = T.payment_events.find((x) => x.razorpay_event_id === b.p_event_id);
    if (!e) { T.payment_events.push({ razorpay_event_id: b.p_event_id, event: b.p_event, payment_id: b.p_payment_id, status: "received", attempts: 1, received_at: new Date().toISOString() }); return ok("new"); }
    if (e.status === "processed" || e.status === "ignored") return ok("duplicate");
    e.attempts++; e.status = "received"; return ok("retry");
  }
  if (fn === "commerce_event_finish") { const e = T.payment_events.find((x) => x.razorpay_event_id === b.p_event_id); if (e) { e.status = b.p_status; e.error = b.p_error; } return ok(null); }
  if (fn === "commerce_apply_payment") {
    const o = ord(b.p_order); if (!o) return bad("order not found");
    if (!o.razorpay_order_id || o.razorpay_order_id !== b.p_rzp_order) return bad("provider order does not match this order");
    if (o.is_test !== !!b.p_test) return bad("payment mode does not match this order");
    const prev = T.payments.find((p) => p.razorpay_payment_id === b.p_payment);
    if (prev && prev.order_id !== o.id) return bad("payment belongs to another order");
    const rec = (st) => { if (prev) { if (!["captured", "refunded"].includes(prev.status)) prev.status = st; } else T.payments.push({ id: h.uid(), order_id: o.id, razorpay_payment_id: b.p_payment, razorpay_order_id: b.p_rzp_order, status: st, amount_paise: b.p_amount, currency: "INR", is_test: o.is_test, created_at: new Date().toISOString() }); };
    if (b.p_status === "failed") { if (prev && ["captured", "refunded"].includes(prev.status)) return ok({ outcome: "ignored_after_capture" }); rec("failed"); if (o.payment_status === "pending") o.last_payment_failure = b.p_failure_reason || b.p_failure_code || "payment failed"; return ok({ outcome: "failed" }); }
    if (b.p_amount !== o.amount_paise || b.p_currency !== "INR") { rec(b.p_status); if (o.fulfilment_state !== "fulfilled") { o.fulfilment_state = "review"; o.review_reason = b.p_amount !== o.amount_paise ? "amount_mismatch" : "currency_mismatch"; } return ok({ outcome: "review" }); }
    if (!(b.p_status === "captured" && b.p_captured)) { rec(b.p_status); return ok({ outcome: b.p_status === "authorized" ? "authorized" : "recorded" }); }
    if (o.payment_status === "paid" && o.razorpay_payment_id !== b.p_payment) { rec("captured"); o.review_reason = o.review_reason || "duplicate_payment"; return ok({ outcome: "duplicate_payment" }); }
    if (o.payment_status === "paid") return ok({ outcome: "already_fulfilled" });
    if (o.payment_status === "refunded") return ok({ outcome: "already_refunded" });
    rec("captured"); o.payment_status = "paid"; o.razorpay_payment_id = b.p_payment; o.paid_at = new Date().toISOString(); o.review_reason = null;
    const tpls = /-pack$/.test(o.product_id) ? (PACK_TEMPLATES[o.product_id] || []) : [o.product_id];
    tpls.forEach((t, i) => T.entitlements.push({ id: h.uid(), owner_id: o.owner_id, order_id: o.id, status: "unused", template_id: t, slot: i + 1, pack_id: /-pack$/.test(o.product_id) ? o.product_id : null, gift_id: null }));
    o.fulfilment_state = "fulfilled"; o.fulfilled_at = new Date().toISOString();
    if (!T.email_outbox.some((x) => x.dedupe_key === "purchase:" + o.id)) T.email_outbox.push({ id: h.uid(), template: "purchase_receipt", recipient_user_id: o.owner_id, dedupe_key: "purchase:" + o.id, status: "pending", payload: {}, created_at: new Date().toISOString() });
    return ok({ outcome: "fulfilled", entitlements: tpls.length });
  }
  if (fn === "commerce_reconcile_candidates") return ok(T.orders.filter((o) => o.razorpay_order_id && o.payment_status === "pending").map((o) => ({ order_id: o.id, razorpay_order_id: o.razorpay_order_id, amount_paise: o.amount_paise, is_test: o.is_test, payment_status: o.payment_status, provider_order_state: o.provider_order_state, fulfilment_state: o.fulfilment_state })));
  if (fn === "commerce_admin_summary") { const z = (t) => { const os = T.orders.filter((o) => !!o.is_test === t && o.payment_status !== "waived"); return { captured_paise: os.filter((o) => o.payment_status === "paid").reduce((s, o) => s + o.amount_paise, 0), fulfilled: os.filter((o) => o.fulfilment_state === "fulfilled").length, pending: os.filter((o) => o.payment_status === "pending").length, failed: os.filter((o) => o.payment_status === "failed").length, review: os.filter((o) => o.fulfilment_state === "review").length, refunded_paise: 0, refund_pending: 0 }; }; return ok({ test: z(true), live: z(false) }); }
  return h.send(h.res, 404, { message: "mock: commerce rpc not implemented: " + fn });
};
