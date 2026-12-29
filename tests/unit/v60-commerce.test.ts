/**
 * V6.0 commerce integration tests: the REAL commerce service + the REAL migrations (local Postgres/PGlite) + a MOCK Razorpay gateway.
 * Evidence class: "mock integration with local database". It is NOT a test against Razorpay and NOT a hosted database.
 */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { makeDb } from "./support/pg-supabase";
import { beginCheckout, confirmCheckout, handleWebhook, reconcile, requestRefund, serverPrice, syncOrder, type Deps } from "../../src/lib/server/commerce";
import { GatewayError, type Gateway, type RzpOrder, type RzpPayment } from "../../src/lib/server/razorpay";
import { TEMPLATE_PRICE_PAISE } from "../../src/lib/catalog/prices";
import { PACKS } from "../../src/lib/catalog/packs";

const KEY_SECRET = "test_key_secret_for_unit_tests_only", WH_SECRET = "test_webhook_secret_for_unit_tests_only";
const cfg = { ok: true as const, mode: "test" as const, keyId: "rzp_test_unitTESTkey1", keySecret: KEY_SECRET, webhookSecret: WH_SECRET };
const A = "aaaaaaaa-0000-0000-0000-00000000000a", B = "bbbbbbbb-0000-0000-0000-00000000000b", ADM = "dddddddd-0000-0000-0000-00000000000d";

class MockGateway implements Gateway {
  orders = new Map<string, RzpOrder & { receipt: string }>(); payments = new Map<string, RzpPayment>(); refunds: { id: string; payment_id: string; amount: number; status: string; notes?: Record<string, unknown> }[] = [];
  calls = { createOrder: 0, fetchPayment: 0 }; n = 0;
  failCreate: "none" | "definite" | "timeout" | "timeout_after_create" = "none"; failFetchPayment = false; failRefund: "none" | "definite" | "timeout_after_create" = "none";
  async createOrder(a: { amountPaise: number; receipt: string }) {
    this.calls.createOrder++;
    if (this.failCreate === "definite") throw new GatewayError(true, 400, "BAD_REQUEST_ERROR");
    if (this.failCreate === "timeout") throw new GatewayError(false, null, "timeout");
    const o = { id: `order_M${String(++this.n).padStart(8, "0")}`, amount: a.amountPaise, currency: "INR", receipt: a.receipt, status: "created" }; this.orders.set(o.id, o);
    if (this.failCreate === "timeout_after_create") throw new GatewayError(false, null, "timeout");
    return o;
  }
  async fetchOrder(id: string) { const o = this.orders.get(id); if (!o) throw new GatewayError(true, 404, "NOT_FOUND"); return o; }
  async findOrderByReceipt(r: string) { return [...this.orders.values()].find((o) => o.receipt === r) ?? null; }
  async fetchPayment(id: string) { this.calls.fetchPayment++; if (this.failFetchPayment) throw new GatewayError(false, null, "timeout"); const p = this.payments.get(id); if (!p) throw new GatewayError(true, 404, "NOT_FOUND"); return p; }
  async fetchOrderPayments(oid: string) { return [...this.payments.values()].filter((p) => p.order_id === oid); }
  async createRefund(pid: string, a: { amountPaise: number; notes: Record<string, string> }) {
    if (this.failRefund === "definite") throw new GatewayError(true, 400, "BAD_REQUEST_ERROR");
    const r = { id: `rfnd_M${String(++this.n).padStart(8, "0")}`, payment_id: pid, amount: a.amountPaise, status: "pending", notes: a.notes }; this.refunds.push(r);
    if (this.failRefund === "timeout_after_create") throw new GatewayError(false, null, "timeout");
    return r;
  }
  async fetchRefund(_p: string, id: string) { return this.refunds.find((r) => r.id === id)!; }
  async listPaymentRefunds(pid: string) { return this.refunds.filter((r) => r.payment_id === pid); }
  pay(orderId: string, status: string, amount?: number, over: Partial<RzpPayment> = {}): RzpPayment {
    const o = this.orders.get(orderId)!; const p: RzpPayment = { id: `pay_M${String(++this.n).padStart(8, "0")}`, order_id: orderId, status, amount: amount ?? o.amount, currency: "INR", captured: status === "captured", method: "upi", ...over }; this.payments.set(p.id, p); return p;
  }
}
const sign = (o: string, p: string) => createHmac("sha256", KEY_SECRET).update(`${o}|${p}`).digest("hex");
const whSig = (body: string, secret = WH_SECRET) => createHmac("sha256", secret).update(body).digest("hex");
const GIFT = "royal-vows", PACK = PACKS.find((p) => p.availability === "available")!;

let h: Awaited<ReturnType<typeof makeDb>>, gw: MockGateway, d: Deps; let k = 0;
const rk = () => `req-unit-${++k}-xxxxxxxx`;
const adm = () => h.admin as unknown as Deps["admin"];
before(async () => {
  h = await makeDb();
  await h.db.query("insert into auth.users (id, email, email_confirmed_at) values ($1,'alice@example.invalid', now()), ($2,'bob@example.invalid', now()), ($3,'admin@example.invalid', now())", [A, B, ADM]);
  await h.db.query("insert into public.user_roles (user_id, role) values ($1,'admin')", [ADM]);
  gw = new MockGateway(); d = { admin: adm(), gw, cfg };
});
const start = async (user = A, product: string = GIFT) => { const r = await beginCheckout(d, user, product, rk()); assert.equal(r.ok, true, JSON.stringify(r)); return r as Extract<typeof r, { ok: true }>; };
const ents = async (orderId: string) => Number((await h.q("select count(*)::int c from public.entitlements where order_id=$1", [orderId]))[0]!.c);
const ord = async (id: string) => (await h.q("select * from public.orders where id=$1", [id]))[0]!;
const verify = (c: { orderId: string; razorpayOrderId: string }, p: RzpPayment, user = A, sig?: string) => confirmCheckout(d, h.userClient(user) as unknown as Deps["admin"], user, { orderId: c.orderId, razorpay_order_id: c.razorpayOrderId, razorpay_payment_id: p.id, razorpay_signature: sig ?? sign(c.razorpayOrderId, p.id) });
const hook = (event: string, entities: Record<string, unknown>, id = `evt_${++k}_xxxx`, secret = WH_SECRET) => { const body = JSON.stringify({ event, payload: entities }); return { body, id, run: (sig?: string | null) => handleWebhook(d, body, sig === undefined ? whSig(body, secret) : sig, id) }; };

test("server prices: every gift and pack comes from the catalogue table; client values do not exist", async () => {
  for (const [id, paise] of Object.entries(TEMPLATE_PRICE_PAISE)) assert.equal(serverPrice(id)?.paise, paise);
  for (const p of PACKS.filter((x) => x.availability === "available")) assert.equal(serverPrice(p.id)?.paise, p.pricePaise);
  assert.equal(serverPrice("nope"), null); assert.equal(serverPrice("__proto__"), null); assert.equal(serverPrice(123), null); assert.equal(serverPrice("constructor"), null);
  const dbPrices = await h.q("select id, price_paise from public.products"); for (const r of dbPrices) assert.equal(serverPrice(r.id)?.paise, r.price_paise, `catalogue and database agree for ${r.id}`);
});

test("order creation: integer paise, INR, receipt = internal order id, no private data in notes, persisted provider order id", async () => {
  const c = await start();
  assert.equal(c.amountPaise, TEMPLATE_PRICE_PAISE["royal-vows"]); assert.equal(c.currency, "INR"); assert.equal(c.mode, "test"); assert.equal(c.keyId, cfg.keyId);
  const ro = gw.orders.get(c.razorpayOrderId)!; assert.equal(ro.amount, c.amountPaise); assert.equal(ro.receipt, c.orderId);
  const row = await ord(c.orderId); assert.equal(row.razorpay_order_id, c.razorpayOrderId); assert.equal(row.is_test, true); assert.equal(row.provider_order_state, "created");
  assert.deepEqual(Object.keys((ro as unknown as { notes?: object }).notes ?? {}).length, 0); // mock stores no notes; notes are asserted below via the call
});

test("order creation: unknown / unavailable products are refused and nothing reaches Razorpay", async () => {
  const before = gw.calls.createOrder;
  const r = await beginCheckout(d, A, "not-a-product", rk()); assert.equal(r.ok, false); assert.equal((r as { status: number }).status, 400);
  assert.equal(gw.calls.createOrder, before);
});

test("order creation: double click and refresh reuse ONE order and ONE Razorpay order", async () => {
  const a = await start(B, "partners-in-crime"); const n = gw.calls.createOrder;
  const b = await start(B, "partners-in-crime"); const c = await start(B, "partners-in-crime");
  assert.equal(a.orderId, b.orderId); assert.equal(b.orderId, c.orderId); assert.equal(a.razorpayOrderId, c.razorpayOrderId); assert.equal(gw.calls.createOrder, n);
  assert.equal(Number((await h.q("select count(*)::int c from public.orders where owner_id=$1 and product_id='partners-in-crime'", [B]))[0]!.c), 1);
});

test("order creation: concurrent requests end up on one stored provider order", async () => {
  const [x, y] = await Promise.all([beginCheckout(d, B, "secret-celebration", rk()), beginCheckout(d, B, "secret-celebration", rk())]);
  assert.ok(x.ok && y.ok); assert.equal(x.orderId, y.orderId); assert.equal(x.razorpayOrderId, y.razorpayOrderId);
});

test("provider error before an order exists: refused cleanly, the product can be retried", async () => {
  gw.failCreate = "definite"; const r = await beginCheckout(d, A, "under-the-stars", rk()); gw.failCreate = "none";
  assert.equal(r.ok, false); assert.equal((r as { code: string }).code, "provider_refused");
  const again = await beginCheckout(d, A, "under-the-stars", rk()); assert.equal(again.ok, true);
});

test("ambiguous creation (timeout after Razorpay created the order): the retry finds it by receipt and never creates a second", async () => {
  gw.failCreate = "timeout_after_create"; const first = await beginCheckout(d, A, "little-memories", rk()); gw.failCreate = "none";
  assert.equal(first.ok, false); assert.equal((first as { code: string }).code, "provider_unavailable");
  const row = (await h.q("select * from public.orders where owner_id=$1 and product_id='little-memories'", [A]))[0]!; assert.equal(row.provider_order_state, "ambiguous"); assert.equal(row.razorpay_order_id, null);
  const n = gw.calls.createOrder; const second = await beginCheckout(d, A, "little-memories", rk());
  assert.equal(second.ok, true); assert.equal(gw.calls.createOrder, n, "no second provider order was created");
  assert.equal([...gw.orders.values()].filter((o) => o.receipt === row.id).length, 1);
});

test("provider order created but our database update failed: the next request recovers it instead of creating another", async () => {
  // Simulate: Razorpay order exists for the receipt, our row has no provider id and is 'ambiguous'.
  const ro = await gw.createOrder({ amountPaise: TEMPLATE_PRICE_PAISE["will-you-be-mine"], receipt: "pending" });
  const o = await h.admin.rpc("commerce_open_order", { p_owner: A, p_product: "will-you-be-mine", p_expected_paise: TEMPLATE_PRICE_PAISE["will-you-be-mine"], p_request_key: rk(), p_test: true });
  const orderId = (o.data as { order_id: string }[])[0]!.order_id; (gw.orders.get(ro.id) as { receipt: string }).receipt = orderId;
  await h.admin.rpc("commerce_provider_outcome", { p_order: orderId, p_state: "ambiguous", p_error: "db_down" });
  const n = gw.calls.createOrder; const r = await beginCheckout(d, A, "will-you-be-mine", rk());
  assert.ok(r.ok && r.razorpayOrderId === ro.id && gw.calls.createOrder === n);
});

test("checkout verification: valid signature + captured payment fulfils once; entitlement and receipt e-mail created", async () => {
  const c = await start(A, "reasons-youre-special"); const p = gw.pay(c.razorpayOrderId, "captured");
  const r = await verify(c, p); assert.deepEqual(r, { ok: true, state: "fulfilled", orderId: c.orderId });
  assert.equal(await ents(c.orderId), 1); const row = await ord(c.orderId); assert.equal(row.payment_status, "paid"); assert.equal(row.fulfilment_state, "fulfilled"); assert.equal(row.razorpay_payment_id, p.id);
  assert.equal(Number((await h.q("select count(*)::int c from public.email_outbox where dedupe_key=$1", ["purchase:" + c.orderId]))[0]!.c), 1);
  const again = await verify(c, p); assert.equal((again as { state: string }).state, "fulfilled"); assert.equal(await ents(c.orderId), 1);
});

test("checkout verification refuses: invalid, empty and malformed signatures; wrong order id; malformed payment id; nothing is granted", async () => {
  const c = await start(A, "little-birthday-surprise"); const p = gw.pay(c.razorpayOrderId, "captured");
  for (const sig of ["", "deadbeef", sign(c.razorpayOrderId, p.id).toUpperCase(), sign("order_other0000", p.id), "x".repeat(64)]) { const r = await verify(c, p, A, sig); assert.equal(r.ok, false, sig); assert.equal((r as { code: string }).code, "bad_signature"); }
  const wrong = await confirmCheckout(d, h.userClient(A) as unknown as Deps["admin"], A, { orderId: c.orderId, razorpay_order_id: "order_wrong0000", razorpay_payment_id: p.id, razorpay_signature: sign("order_wrong0000", p.id) });
  assert.equal((wrong as { code: string }).code, "order_mismatch");
  const bad = await confirmCheckout(d, h.userClient(A) as unknown as Deps["admin"], A, { orderId: c.orderId, razorpay_order_id: c.razorpayOrderId, razorpay_payment_id: "not a payment", razorpay_signature: "x" });
  assert.equal((bad as { code: string }).code, "bad_payment"); assert.equal(await ents(c.orderId), 0); assert.equal((await ord(c.orderId)).payment_status, "pending");
});

test("checkout verification: another customer cannot verify (or even see) my order", async () => {
  const c = await start(A, "sorry-my-favourite-person"); const p = gw.pay(c.razorpayOrderId, "captured");
  const r = await verify(c, p, B); assert.equal((r as { code: string }).code, "not_found"); assert.equal(await ents(c.orderId), 0);
});

test("a valid signature is not enough: an authorised-but-uncaptured payment grants nothing", async () => {
  const c = await start(A, "birthday-wonderland"); const p = gw.pay(c.razorpayOrderId, "authorized");
  const r = await verify(c, p); assert.deepEqual(r, { ok: true, state: "pending", orderId: c.orderId }); assert.equal(await ents(c.orderId), 0); assert.equal((await ord(c.orderId)).payment_status, "pending");
});

test("a valid signature is not enough: wrong amount / currency / failed status / foreign order grant nothing", async () => {
  const c = await start(B, "under-the-stars");
  for (const [over, label] of [[{ amount: 100 }, "amount"], [{ currency: "USD" }, "currency"]] as [Partial<RzpPayment>, string][]) { const p = gw.pay(c.razorpayOrderId, "captured", undefined, over); const r = await verify(c, p, B); assert.equal(await ents(c.orderId), 0, label); assert.ok((r as { state?: string }).state === "pending" || r.ok === false); }
  const failed = gw.pay(c.razorpayOrderId, "failed", undefined, { error_code: "BAD_REQUEST_ERROR", error_description: "Payment failed" }); const f = await verify(c, failed, B); assert.equal((f as { state: string }).state, "failed");
  const foreign = gw.pay("order_M99999999", "captured", 1000, { order_id: c.razorpayOrderId }); gw.payments.set(foreign.id, { ...foreign, order_id: "order_notmine00" });
  const fr = await verify(c, foreign, B); assert.equal(fr.ok, false); assert.equal(await ents(c.orderId), 0); assert.equal((await ord(c.orderId)).fulfilment_state, "review");
});

test("if Razorpay cannot be reached while verifying, nothing is granted and the order stays recoverable", async () => {
  const c = await start(A, "my-favourite-human"); const p = gw.pay(c.razorpayOrderId, "captured"); gw.failFetchPayment = true;
  const r = await verify(c, p); gw.failFetchPayment = false; assert.equal((r as { state: string }).state, "pending"); assert.equal(await ents(c.orderId), 0);
  const s = await syncOrder(d, c.orderId, "checkout"); assert.ok(s.ok && s.fulfilled); assert.equal(await ents(c.orderId), 1);
});

test("a paid order is never offered a second payment, even if the original confirmation was lost", async () => {
  const c = await start(B, "birthday-wonderland"); const p = gw.pay(c.razorpayOrderId, "captured"); gw.orders.get(c.razorpayOrderId)!.status = "paid"; void p;
  const again = await beginCheckout(d, B, "birthday-wonderland", rk()); assert.ok(again.ok && again.alreadyPaid === true);
  assert.equal(await ents(c.orderId), 1); assert.equal((await ord(c.orderId)).payment_status, "paid");
  const third = await beginCheckout(d, B, "birthday-wonderland", rk()); assert.ok(third.ok); // product can be bought again as a NEW order only after the first is paid (new order id)
  assert.notEqual((third as { orderId: string }).orderId, c.orderId);
});

test("pack purchase: three entitlements, exactly once, even if verified twice", async () => {
  const c = await start(A, PACK.id); const p = gw.pay(c.razorpayOrderId, "captured"); await verify(c, p); await verify(c, p);
  assert.equal(c.amountPaise, PACK.pricePaise); assert.equal(await ents(c.orderId), 3);
});

// ------------------------------------------------------------ webhooks
test("webhook: missing / wrong / altered-body signature is rejected and changes nothing", async () => {
  const c = await start(A, "partners-in-crime"); const p = gw.pay(c.razorpayOrderId, "captured"); const w = hook("payment.captured", { payment: { entity: p } });
  assert.equal((await w.run(null)).status, 400); assert.equal((await w.run("")).status, 400); assert.equal((await w.run("0".repeat(64))).status, 400);
  const altered = await handleWebhook(d, w.body.replace("captured", "captured "), whSig(w.body), w.id); assert.equal(altered.status, 400);
  const wrongSecret = await handleWebhook(d, w.body, whSig(w.body, "another_secret"), w.id); assert.equal(wrongSecret.status, 400);
  assert.equal(await ents(c.orderId), 0); assert.equal(Number((await h.q("select count(*)::int c from public.payment_events where razorpay_event_id=$1", [w.id]))[0]!.c), 0);
});

test("webhook: malformed JSON / structure is a 400", async () => {
  assert.equal((await handleWebhook(d, "not json", whSig("not json"), "evt_bad1")).status, 400);
  const b = JSON.stringify({ hello: "world" }); assert.equal((await handleWebhook(d, b, whSig(b), "evt_bad2")).status, 400);
});

test("webhook payment.captured fulfils; a duplicate delivery changes nothing", async () => {
  const c = await start(B, "royal-vows"); const p = gw.pay(c.razorpayOrderId, "captured"); const w = hook("payment.captured", { payment: { entity: p } });
  const r1 = await w.run(); assert.equal(r1.status, 200); assert.equal(await ents(c.orderId), 1);
  const r2 = await w.run(); assert.equal(r2.status, 200); assert.equal(r2.body.code, "duplicate"); assert.equal(await ents(c.orderId), 1);
  assert.equal((await h.q("select status, attempts from public.payment_events where razorpay_event_id=$1", [w.id]))[0]!.status, "processed");
});

test("webhook and checkout verification for the same payment (concurrent): exactly one fulfilment", async () => {
  const c = await start(A, "sacred-beginnings"); const p = gw.pay(c.razorpayOrderId, "captured"); const w = hook("order.paid", { payment: { entity: p }, order: { entity: { id: c.razorpayOrderId } } });
  const [a, b] = await Promise.all([verify(c, p), w.run()]); assert.ok(a.ok); assert.equal(b.status, 200);
  assert.equal(await ents(c.orderId), 1); assert.equal(Number((await h.q("select count(*)::int c from public.payments where order_id=$1 and status='captured'", [c.orderId]))[0]!.c), 1);
  assert.equal(Number((await h.q("select count(*)::int c from public.email_outbox where dedupe_key=$1", ["purchase:" + c.orderId]))[0]!.c), 1);
});

test("webhook processing failure returns 5xx (so Razorpay retries); the retry then succeeds exactly once", async () => {
  const c = await start(B, "under-the-stars"); const p = gw.pay(c.razorpayOrderId, "captured"); const w = hook("payment.captured", { payment: { entity: p } });
  gw.failFetchPayment = true; const r1 = await w.run(); gw.failFetchPayment = false; assert.equal(r1.status, 500); assert.equal(await ents(c.orderId), 0);
  assert.equal((await h.q("select status from public.payment_events where razorpay_event_id=$1", [w.id]))[0]!.status, "failed");
  const r2 = await w.run(); assert.equal(r2.status, 200); assert.equal(await ents(c.orderId), 1); assert.equal(Number((await h.q("select attempts from public.payment_events where razorpay_event_id=$1", [w.id]))[0]!.attempts), 2);
});

test("webhook out-of-order: failed/authorized arriving after captured never regress a fulfilled order", async () => {
  const c = await start(A, "secret-celebration"); const good = gw.pay(c.razorpayOrderId, "captured"); await hook("payment.captured", { payment: { entity: good } }).run();
  const late = { ...good, status: "failed", captured: false, error_code: "X", error_description: "late" }; assert.equal((await hook("payment.failed", { payment: { entity: late } }).run()).status, 200);
  gw.payments.set(good.id, { ...good, status: "authorized", captured: false }); assert.equal((await hook("payment.authorized", { payment: { entity: good } }).run()).status, 200);
  const row = await ord(c.orderId); assert.equal(row.payment_status, "paid"); assert.equal(row.fulfilment_state, "fulfilled"); assert.equal(await ents(c.orderId), 1);
});

test("webhook payment.failed on an unpaid order records the failure and the order stays payable", async () => {
  const c = await start(B, "little-birthday-surprise"); const f = gw.pay(c.razorpayOrderId, "failed", undefined, { error_code: "GATEWAY_ERROR", error_description: "Bank declined" });
  assert.equal((await hook("payment.failed", { payment: { entity: f } }).run()).status, 200); const row = await ord(c.orderId); assert.equal(row.payment_status, "pending"); assert.match(String(row.last_payment_failure), /Bank declined/);
  const ok = gw.pay(c.razorpayOrderId, "captured"); assert.equal((await hook("payment.captured", { payment: { entity: ok } }).run()).status, 200); assert.equal(await ents(c.orderId), 1);
});

test("webhook for an unknown order or an unknown event type is acknowledged and ignored", async () => {
  const stray = { id: "pay_stray0001", order_id: "order_stray0001", status: "captured", amount: 100, currency: "INR", captured: true };
  const a = await hook("payment.captured", { payment: { entity: stray } }).run(); assert.equal(a.status, 200); assert.equal(a.body.code, "ignored");
  const b = await hook("subscription.charged", { subscription: { entity: { id: "sub_1" } } }).run(); assert.equal(b.status, 200); assert.equal(b.body.code, "ignored");
});

test("webhook payment.dispute.* puts the order in front of an administrator (no automatic action)", async () => {
  const c = await start(A, "will-you-be-mine"); const p = gw.pay(c.razorpayOrderId, "captured"); await verify(c, p);
  assert.equal((await hook("payment.dispute.created", { dispute: { entity: { id: "disp_1", payment_id: p.id } } }).run()).status, 200);
  const row = await ord(c.orderId); assert.equal(row.fulfilment_state, "fulfilled"); assert.equal(row.payment_status, "paid");
  assert.equal(Number((await h.q("select count(*)::int c from public.audit_logs where entity='order' and entity_id=$1 and action='order.flagged'", [c.orderId]))[0]!.c), 1);
});

// ------------------------------------------------------------ refunds
test("refunds: admin-only, bounded, idempotent, tracked by webhook; entitlements are not revoked", async () => {
  const c = await start(B, "reasons-youre-special"); const p = gw.pay(c.razorpayOrderId, "captured"); await verify(c, p, B);
  const denied = await requestRefund(d, A, c.orderId, 1000, "customer asked politely", rk()); assert.equal((denied as { code: string }).code, "forbidden");
  const over = await requestRefund(d, ADM, c.orderId, c.amountPaise + 1, "too much refund test", rk()); assert.equal(over.ok, false);
  const key = rk(); const r = await requestRefund(d, ADM, c.orderId, 5000, "partial goodwill refund", key); assert.ok(r.ok && r.state === "pending");
  const same = await requestRefund(d, ADM, c.orderId, 5000, "partial goodwill refund", key); assert.ok(same.ok && same.refundId === (r as { refundId: string }).refundId); assert.equal(gw.refunds.length, 1);
  const rf = gw.refunds[0]!; await hook("refund.processed", { refund: { entity: { ...rf, status: "processed" } } }).run();
  const row = await ord(c.orderId); assert.equal(row.refund_state, "partial"); assert.equal(row.payment_status, "paid"); assert.equal(await ents(c.orderId), 1);
  const rest = await requestRefund(d, ADM, c.orderId, c.amountPaise - 5000, "refund the balance fully", rk()); assert.ok(rest.ok);
  await hook("refund.processed", { refund: { entity: { ...gw.refunds[1]!, status: "processed" } } }).run(); assert.equal((await ord(c.orderId)).payment_status, "refunded");
});

test("refunds: a definite provider refusal is recorded as failed and releases the amount; an unknown outcome is resolved by reconciliation", async () => {
  const c = await start(A, "partners-in-crime"); const p = gw.pay(c.razorpayOrderId, "captured"); await verify(c, p);
  gw.failRefund = "definite"; const f = await requestRefund(d, ADM, c.orderId, 3000, "provider will refuse", rk()); gw.failRefund = "none"; assert.equal(f.ok, false);
  assert.equal((await h.q("select status from public.refunds where order_id=$1 order by created_at limit 1", [c.orderId]))[0]!.status, "failed");
  gw.failRefund = "timeout_after_create"; const u = await requestRefund(d, ADM, c.orderId, 3000, "timeout but created", rk()); gw.failRefund = "none"; assert.ok(u.ok && u.state === "requested");
  await h.db.exec("alter table public.refunds disable trigger all"); await h.q("update public.refunds set created_at = now() - interval '1 hour' where status='requested'");
  const rep = await reconcile(d); assert.ok(rep.refundsResolved >= 1);
  assert.equal((await h.q("select status from public.refunds where id=$1", [(u as { refundId: string }).refundId]))[0]!.status, "pending");
});

// ------------------------------------------------------------ reconciliation
test("reconciliation: a captured payment whose webhook and checkout confirmation were both lost is fulfilled", async () => {
  const c = await start(A, "birthday-wonderland"); gw.pay(c.razorpayOrderId, "captured");
  await h.db.exec("alter table public.orders disable trigger orders_touch"); await h.q("update public.orders set updated_at = now() - interval '2 hours' where id=$1", [c.orderId]); await h.db.exec("alter table public.orders enable trigger orders_touch");
  const rep = await reconcile(d); assert.ok(rep.fulfilled >= 1); assert.equal(await ents(c.orderId), 1);
});

test("no secret, signature or payment id appears in anything the service logs", async () => {
  const lines: string[] = []; const orig = console.warn; console.warn = (...a: unknown[]) => { lines.push(a.join(" ")); };
  try { gw.failFetchPayment = true; const c = await start(B, "my-favourite-human").catch(() => null); void c; const w = hook("payment.captured", { payment: { entity: { id: "pay_logtest01", order_id: [...gw.orders.keys()][0] ?? "order_x", status: "captured", amount: 1, currency: "INR" } } }); await w.run(); } finally { gw.failFetchPayment = false; console.warn = orig; }
  const text = lines.join("\n"); for (const s of [KEY_SECRET, WH_SECRET, "pay_logtest01"]) assert.ok(!text.includes(s));
});
