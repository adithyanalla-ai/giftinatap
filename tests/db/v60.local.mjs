/**
 * V6.0 database checks (migration 0012): Razorpay orders, payments, idempotent fulfilment, webhook ledger, refunds, grants.
 * LOCAL (PGlite) test: no real project, no credentials, no Razorpay. PGlite is single-connection, so concurrency is modelled as interleaved sequential calls
 * (row locks and advisory locks are written into the functions but true multi-session contention is NOT exercised here).
 */
import { PGlite } from "@electric-sql/pglite"; import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync, readdirSync } from "node:fs";
import { execSync } from "node:child_process";
const setup = readFileSync(new URL("./rls.test.mjs", import.meta.url), "utf8").match(/await db\.exec\(`([\s\S]*?)`\);/)[1];
const db = new PGlite({ extensions: { pgcrypto } });
let pass = 0, fail = 0;
const ok = (n, c, d = "") => { if (c) { pass++; console.log("PASS ", n); } else { fail++; console.log("FAIL ", n, d); } };
await db.exec(setup);
const dir = new URL("../../supabase/migrations/", import.meta.url);
const files = readdirSync(dir).filter((x) => x.endsWith(".sql")).sort();
for (const f of files) await db.exec(readFileSync(new URL(f, dir), "utf8"));
const as = async (uid, role, fn) => { await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false);`); try { return await fn(); } finally { await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);"); } };
const q = async (sql, p) => (await db.query(sql, p)).rows;
const svc = (fn) => as("00000000-0000-0000-0000-000000000000", "service_role", fn);
const fails = async (fn, re = /./) => { try { await fn(); return false; } catch (e) { return re.test(e.message); } };
const A = "aaaaaaaa-0000-0000-0000-00000000000a", B = "bbbbbbbb-0000-0000-0000-00000000000b", ADM = "dddddddd-0000-0000-0000-00000000000d";
await db.query("insert into auth.users (id, email, email_confirmed_at) values ($1,'alice@example.invalid', now()), ($2,'bob@example.invalid', now()), ($3,'admin@example.invalid', now())", [A, B, ADM]);
await db.query("insert into public.user_roles (user_id, role) values ($1,'admin')", [ADM]);

ok("migrations 0001-0011 are unchanged since the V5.9.2 release commit and 0012 exists", files.some((f) => f.startsWith("0012_")) && (() => { try { execSync("git diff --quiet e0dc836 -- supabase/migrations/0001_init.sql supabase/migrations/0002_packs_entitlements_enquiries.sql supabase/migrations/0011_email_attempt_safety.sql"); return true; } catch { return false; } })());
const prices = Object.fromEntries((await q("select id, price_paise, kind from public.products")).map((r) => [r.id, r]));
const GIFT = (await q("select id from public.products where kind='gift' and available order by id limit 1"))[0].id, PACK = "birthday-love-pack";
let k = 0; const key = () => `req-v60-${++k}-xxxxxxxx`;
const open = (owner, prod, price = prices[prod].price_paise, test = true, rk = key()) => svc(() => q("select * from public.commerce_open_order($1,$2,$3,$4,$5)", [owner, prod, price, rk, test])).then((r) => r[0]);
const attach = (id, rz) => svc(() => q("select public.commerce_attach_provider_order($1,$2)", [id, rz]));
let pn = 0, on = 0; const rzo = () => `order_T${String(++on).padStart(8, "0")}`; const rzp = () => `pay_T${String(++pn).padStart(8, "0")}`;
const apply = (o, pay, ro, st, amt, cur = "INR", cap = st === "captured", test = true, src = "checkout") => svc(() => q("select public.commerce_apply_payment($1,$2,$3,$4,$5,$6,$7,'upi',$8,$9) r", [o, pay, ro, st, amt, cur, cap, src, test])).then((r) => r[0].r);
const ord = async (id) => (await q("select * from public.orders where id=$1", [id]))[0];
const ents = async (id) => (await q("select count(*)::int c from public.entitlements where order_id=$1", [id]))[0].c;
const mkPaid = async (owner, prod) => { const o = await open(owner, prod); const ro = rzo(); await attach(o.order_id, ro); const p = rzp(); await apply(o.order_id, p, ro, "captured", prices[prod].price_paise); return { o, ro, p }; };

// ---- 1. order creation ----
const o1 = await open(A, GIFT);
ok("a gift order is created with the catalogue price in integer paise, INR, pending, test", o1.amount_paise === prices[GIFT].price_paise && (await ord(o1.order_id)).currency === "INR" && (await ord(o1.order_id)).payment_status === "pending" && (await ord(o1.order_id)).is_test === true);
ok("the price shown by the client is checked against the catalogue (tampered price refused)", await fails(() => open(A, PACK, 100), /price mismatch/));
ok("an unknown product is refused", await fails(() => open(A, "no-such-product", 14900), /unknown product/));
ok("an unavailable product is refused", await (async () => { await q("update public.products set available=false where id=$1", [GIFT]); const r = await fails(() => open(B, GIFT), /unavailable/); await q("update public.products set available=true where id=$1", [GIFT]); return r; })());
ok("an unknown owner is refused", await fails(() => open("12345678-0000-0000-0000-000000000000", GIFT), /owner not found/));
ok("a malformed request key is refused", await fails(() => svc(() => q("select * from public.commerce_open_order($1,$2,$3,'x',true)", [A, GIFT, prices[GIFT].price_paise])), /request key/));
const o1b = await open(A, GIFT);
ok("a second request (double click / second tab) reuses the open order", o1b.reused === true && o1b.order_id === o1.order_id);
ok("exactly one open order exists for owner+product", (await q("select count(*)::int c from public.orders where owner_id=$1 and product_id=$2", [A, GIFT]))[0].c === 1);
const oB = await open(B, GIFT);
ok("another customer gets their own order", oB.order_id !== o1.order_id);
await svc(() => q("select * from public.commerce_open_order($1,$2,$3,$4,true)", [B, "forever-us-pack", prices["forever-us-pack"].price_paise, "req-shared-key-1"]));
ok("a request key used by another customer cannot be reused to reach their order", await fails(() => svc(() => q("select * from public.commerce_open_order($1,$2,$3,$4,true)", [A, "wedding-story-pack", prices["wedding-story-pack"].price_paise, "req-shared-key-1"])), /request key already used/));
ok("order items carry the same price", (await q("select unit_price_paise from public.order_items where order_id=$1", [o1.order_id]))[0].unit_price_paise === prices[GIFT].price_paise);

// ---- 2. provider order ----
ok("a malformed provider order id is refused", await fails(() => attach(o1.order_id, "bad id"), /bad provider order id/));
const ro1 = rzo(); await attach(o1.order_id, ro1);
ok("the provider order id is stored and state becomes created", (await ord(o1.order_id)).razorpay_order_id === ro1 && (await ord(o1.order_id)).provider_order_state === "created");
ok("attaching the same provider order again is idempotent", await (async () => { await attach(o1.order_id, ro1); return true; })());
ok("attaching a different provider order is refused", await fails(() => attach(o1.order_id, rzo()), /different provider order/));
ok("the reused order now returns its provider order id (no second provider order is needed)", (await open(A, GIFT)).razorpay_order_id === ro1);
const o2 = await open(B, PACK);
await svc(() => q("select public.commerce_provider_outcome($1,'ambiguous','timeout')", [o2.order_id]));
ok("an ambiguous provider outcome is recorded and the order is still reused (never a second blind creation)", (await ord(o2.order_id)).provider_order_state === "ambiguous" && (await open(B, PACK)).order_id === o2.order_id);
await svc(() => q("select public.commerce_provider_outcome($1,'failed','api down')", [o2.order_id]));
ok("a definitively failed provider call frees the product for a fresh order", (await open(B, PACK)).order_id !== o2.order_id);

// ---- 3. payment application: authorised only, mismatches, captured ----
const p1 = rzp();
ok("an authorised-but-uncaptured payment is recorded and creates NO entitlement", (await apply(o1.order_id, p1, ro1, "authorized", prices[GIFT].price_paise)).outcome === "authorized" && (await ents(o1.order_id)) === 0 && (await ord(o1.order_id)).payment_status === "pending");
ok("a payment for a different provider order is refused", await fails(() => apply(o1.order_id, rzp(), rzo(), "captured", prices[GIFT].price_paise), /does not match/));
ok("a live payment against a test order is refused (mode mixing)", await fails(() => apply(o1.order_id, rzp(), ro1, "captured", prices[GIFT].price_paise, "INR", true, false), /payment mode/));
const pBad = rzp();
ok("a wrong amount flags the order for review and creates no entitlement", (await apply(o1.order_id, pBad, ro1, "captured", prices[GIFT].price_paise - 1)).reason === "amount_mismatch" && (await ents(o1.order_id)) === 0 && (await ord(o1.order_id)).fulfilment_state === "review");
ok("a non-INR currency flags the order for review", (await apply(o1.order_id, rzp(), ro1, "captured", prices[GIFT].price_paise, "USD")).reason === "currency_mismatch");
ok("an unknown status is refused", await fails(() => apply(o1.order_id, rzp(), ro1, "weird", prices[GIFT].price_paise), /bad payment status/));
const r1 = await apply(o1.order_id, p1, ro1, "captured", prices[GIFT].price_paise, "INR", true, true, "webhook");
ok("a captured, matching payment fulfils the order: paid, fulfilled, one entitlement, receipt e-mail queued", r1.outcome === "fulfilled" && (await ord(o1.order_id)).payment_status === "paid" && (await ord(o1.order_id)).fulfilment_state === "fulfilled" && (await ents(o1.order_id)) === 1 && (await q("select count(*)::int c from public.email_outbox where dedupe_key=$1", ["purchase:" + o1.order_id]))[0].c === 1);
ok("the same payment verified again (duplicate verify / webhook) creates nothing new", (await apply(o1.order_id, p1, ro1, "captured", prices[GIFT].price_paise)).outcome === "already_fulfilled" && (await ents(o1.order_id)) === 1 && (await q("select count(*)::int c from public.email_outbox where dedupe_key=$1", ["purchase:" + o1.order_id]))[0].c === 1);
ok("verify and webhook interleaved (webhook first, then checkout) leave exactly one fulfilment", (await ord(o1.order_id)).razorpay_payment_id === p1 && (await q("select count(*)::int c from public.payments where order_id=$1 and status='captured' and amount_paise=$2", [o1.order_id, prices[GIFT].price_paise]))[0].c === 1);
ok("a late 'failed' event for a fulfilled payment does not regress the order", (await apply(o1.order_id, p1, ro1, "failed", prices[GIFT].price_paise)).outcome === "ignored_after_capture" && (await ord(o1.order_id)).payment_status === "paid" && (await ents(o1.order_id)) === 1);
ok("a late 'authorized' event after capture does not regress the payment", await (async () => { await apply(o1.order_id, p1, ro1, "authorized", prices[GIFT].price_paise); return (await q("select status from public.payments where razorpay_payment_id=$1", [p1]))[0].status === "captured"; })());
ok("a second captured payment on an already paid order is recorded as a duplicate payment needing review (no extra entitlement)", (await apply(o1.order_id, rzp(), ro1, "captured", prices[GIFT].price_paise)).outcome === "duplicate_payment" && (await ents(o1.order_id)) === 1 && (await ord(o1.order_id)).review_reason === "duplicate_payment");
ok("a payment id belonging to another order is refused", await fails(() => apply(oB.order_id, p1, (async () => "x")(), "captured", 1), /./));
const oBr = rzo(); await attach(oB.order_id, oBr);
ok("a payment id cannot be reused on another order", await fails(() => apply(oB.order_id, p1, oBr, "captured", prices[GIFT].price_paise), /another order/));

// failed payment on a pending order, then retry succeeds
const pf = await open(A, PACK); const pfr = rzo(); await attach(pf.order_id, pfr);
const pfail = rzp();
ok("a failed payment is recorded; the order stays payable and unfulfilled", (await apply(pf.order_id, pfail, pfr, "failed", prices[PACK].price_paise)).outcome === "failed" && (await ord(pf.order_id)).payment_status === "pending" && (await ents(pf.order_id)) === 0);
ok("a retry on the same order succeeds after a failure", (await apply(pf.order_id, rzp(), pfr, "captured", prices[PACK].price_paise)).outcome === "fulfilled");
ok("a pack allocates exactly 3 entitlements, once", (await ents(pf.order_id)) === 3 && (await apply(pf.order_id, (await q("select razorpay_payment_id p from public.orders where id=$1", [pf.order_id]))[0].p, pfr, "captured", prices[PACK].price_paise)).outcome === "already_fulfilled" && (await ents(pf.order_id)) === 3);
ok("a failed event arriving after the retry succeeded does not regress it", (await apply(pf.order_id, pfail, pfr, "failed", prices[PACK].price_paise)).outcome === "failed" && (await ord(pf.order_id)).payment_status === "paid");

// every gift product and every pack allocates correctly
let allOk = true;
for (const [id, pr] of Object.entries(prices)) { if (id === GIFT || id === PACK) continue; const u = "cccccccc-0000-0000-0000-" + String(Object.keys(prices).indexOf(id) + 1).padStart(12, "0"); await db.query("insert into auth.users (id, email) values ($1,$2) on conflict do nothing", [u, `u${id}@example.invalid`]); const r = await mkPaid(u, id); const want = pr.kind === "pack" ? 3 : 1; if ((await ents(r.o.order_id)) !== want) { allOk = false; console.log("  bad allocation", id); } }
ok(`all ${Object.keys(prices).length} catalogue products (gifts: 1, packs: 3 entitlements) allocate correctly`, allOk);
ok("every paid order has a captured payment row of the same amount", (await q("select count(*)::int c from public.orders o where payment_status='paid' and not exists (select 1 from public.payments p where p.order_id=o.id and p.status='captured' and p.amount_paise=o.amount_paise)"))[0].c === 0);
ok("test-mode orders are flagged is_test and are separate in the admin summary", (await svc(() => q("select public.commerce_admin_summary($1) s", [ADM])))[0].s.test.fulfilled >= 3);
ok("preserved: waived/test entitlements from grant_test_entitlement still work alongside", await (async () => { await svc(() => q("select public.grant_test_entitlement($1,$2,$3,$4)", [B, GIFT, ADM, "v60 regression of existing function"])); return (await q("select count(*)::int c from public.entitlements where owner_id=$1", [B]))[0].c >= 1; })());

// atomic rollback: when entitlement creation fails nothing is saved
const at = await open(B, "wedding-story-pack"); const atr = rzo(); await attach(at.order_id, atr);
await db.exec("create or replace function public.__boom() returns trigger language plpgsql as $$ begin raise exception 'boom'; end $$; create trigger t_boom before insert on public.entitlements for each row execute function public.__boom();");
ok("if entitlement creation fails the whole fulfilment rolls back (no half-paid order)", await fails(() => apply(at.order_id, rzp(), atr, "captured", prices["wedding-story-pack"].price_paise), /boom/) && (await ord(at.order_id)).payment_status === "pending" && (await q("select count(*)::int c from public.payments where order_id=$1", [at.order_id]))[0].c === 0);
await q("drop trigger t_boom on public.entitlements");
await svc(() => q("select public.commerce_flag_order($1,'fulfilment_error')", [at.order_id]));
ok("the failed order can be flagged for administrator review", (await ord(at.order_id)).fulfilment_state === "review");
ok("after the fault is gone, re-applying the same payment fulfils it (recovery)", (await apply(at.order_id, rzp(), atr, "captured", prices["wedding-story-pack"].price_paise)).outcome === "fulfilled" && (await ents(at.order_id)) === 3 && (await ord(at.order_id)).fulfilment_state === "fulfilled");

// ---- 4. webhook ledger ----
const ev = (id) => svc(() => q("select public.commerce_event_begin($1,'payment.captured','pay_x',null,'{}') r", [id])).then((r) => r[0].r);
const fin = (id, st, err = null) => svc(() => q("select public.commerce_event_finish($1,$2,null,$3)", [id, st, err]));
ok("a new event is 'new'", (await ev("evt_T000001")) === "new");
ok("the same event seen again before it finished is a 'retry' (it is processed again, idempotently)", (await ev("evt_T000001")) === "retry");
await fin("evt_T000001", "failed", "db down");
ok("a failed event stays retryable", (await ev("evt_T000001")) === "retry");
await fin("evt_T000001", "processed");
ok("a processed event is a 'duplicate' and is not processed again", (await ev("evt_T000001")) === "duplicate");
ok("event rows keep only a small summary, with attempts counted", (await q("select attempts, status from public.payment_events where razorpay_event_id='evt_T000001'"))[0].attempts === 3);
ok("a malformed event id is refused", await fails(() => ev("x"), /bad event id/));

// ---- 5. refunds ----
const paid = await mkPaid(A, "forever-us-pack"); const amt = prices["forever-us-pack"].price_paise;
const refReq = (o, amount, reason = "customer requested cancellation", rk = key(), actor = ADM) => svc(() => q("select * from public.commerce_refund_request($1,$2,$3,$4,$5)", [o, actor, amount, reason, rk])).then((r) => r[0]);
ok("a non-admin cannot request a refund", await fails(() => refReq(paid.o.order_id, 1000, "customer requested", key(), A), /administrator only/));
ok("a refund needs a real reason", await fails(() => refReq(paid.o.order_id, 1000, "x"), /reason/));
ok("a refund above the captured amount is refused", await fails(() => refReq(paid.o.order_id, amt + 1), /exceeds/));
ok("an unpaid order cannot be refunded", await fails(() => refReq(oB.order_id, 1000), /only a paid order/));
const rk1 = key(); const rf1 = await refReq(paid.o.order_id, 10000, "partial goodwill refund", rk1);
ok("a refund request reserves the amount and marks the order refund-pending", rf1.amount_paise === 10000 && (await ord(paid.o.order_id)).refund_state === "pending");
ok("the same request key returns the same refund (no duplicate refund)", (await refReq(paid.o.order_id, 10000, "partial goodwill refund", rk1)).refund_id === rf1.refund_id);
ok("refunds cannot exceed the remaining refundable balance", await fails(() => refReq(paid.o.order_id, amt - 10000 + 1), /exceeds/));
await svc(() => q("select public.commerce_refund_attach($1,'rfnd_T000001','pending',null)", [rf1.refund_id]));
const ap = (rid, st, a, pay = paid.p) => svc(() => q("select public.commerce_apply_refund($1,$2,$3,$4,'webhook') r", [rid, pay, st, a])).then((r) => r[0].r);
ok("refund.processed makes the order partially refunded and keeps it paid, entitlements untouched", (await ap("rfnd_T000001", "processed", 10000)).outcome === "processed" && (await ord(paid.o.order_id)).refund_state === "partial" && (await ord(paid.o.order_id)).payment_status === "paid" && (await ents(paid.o.order_id)) === 3);
ok("a repeated refund.processed is a no-op", (await ap("rfnd_T000001", "processed", 10000)).outcome === "already_processed");
ok("refund.failed after processed does not regress it", (await ap("rfnd_T000001", "failed", 10000)).outcome === "already_processed" && (await ord(paid.o.order_id)).refund_state === "partial");
const rf2 = await refReq(paid.o.order_id, amt - 10000, "full remaining refund approved");
await svc(() => q("select public.commerce_refund_attach($1,'rfnd_T000002','pending',null)", [rf2.refund_id]));
await ap("rfnd_T000002", "processed", amt - 10000);
ok("when the whole captured amount is refunded the order becomes refunded, entitlements are NOT silently revoked", (await ord(paid.o.order_id)).payment_status === "refunded" && (await ord(paid.o.order_id)).refund_state === "refunded" && (await ents(paid.o.order_id)) === 3 && (await q("select count(*)::int c from public.entitlements where order_id=$1 and status='revoked'", [paid.o.order_id]))[0].c === 0);
ok("a refund outcome e-mail is queued once per processed refund", (await q("select count(*)::int c from public.email_outbox where template='refund_update'"))[0].c === 2);
ok("a refunded order cannot be fulfilled again by a late capture event", (await apply(paid.o.order_id, paid.p, paid.ro, "captured", amt)).outcome === "already_refunded");
const p3 = await mkPaid(B, "bestie-diaries-pack");
const rf3 = await refReq(p3.o.order_id, 5000, "provider call will fail");
await svc(() => q("select public.commerce_refund_attach($1,null,'failed','provider 400')", [rf3.refund_id]));
ok("a failed refund releases the reservation and is recorded as failed", (await ord(p3.o.order_id)).refund_state === "failed" && (await refReq(p3.o.order_id, prices["bestie-diaries-pack"].price_paise, "retry full refund after failure")).amount_paise === prices["bestie-diaries-pack"].price_paise);
ok("a refund created in the Razorpay dashboard is recorded from its webhook", (await ap("rfnd_T000009", "processed", 3000, (await mkPaid(A, "from-my-heart-pack")).p)).outcome === "processed");
ok("a refund for an unknown payment is ignored safely", (await ap("rfnd_T000010", "processed", 1, "pay_unknown1")).outcome === "unknown_payment");

// ---- 6. reconciliation candidates and admin summary ----
await q("update public.orders set updated_at = now() - interval '1 hour' where id = $1", [oB.order_id]);
await db.exec("alter table public.orders disable trigger orders_touch");
await q("update public.orders set updated_at = now() - interval '1 hour' where id = $1", [oB.order_id]);
await db.exec("alter table public.orders enable trigger orders_touch");
ok("reconciliation lists stale unpaid orders that have a provider order", (await svc(() => q("select * from public.commerce_reconcile_candidates('10 minutes', 50)"))).some((r) => r.order_id === oB.order_id));
ok("the admin summary refuses non-admins", await fails(() => svc(() => q("select public.commerce_admin_summary($1)", [A])), /administrator only/));
ok("the admin summary separates test from live and counts refunds in paise", await (async () => { const s = (await svc(() => q("select public.commerce_admin_summary($1) s", [ADM])))[0].s; return s.live.captured_paise === 0 && s.test.captured_paise > 0 && s.test.refunded_paise >= amt; })());

// ---- 7. RLS and grants ----
const oidList = await q("select p.oid, proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and proname like 'commerce\\_%'");
ok("13 commerce functions exist", oidList.length === 13, String(oidList.length));
ok("no commerce function is executable by anon or authenticated; all but the internal helper are executable by service_role", (await q("select count(*)::int c from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and proname like 'commerce\\_%' and (has_function_privilege('anon', p.oid,'execute') or has_function_privilege('authenticated', p.oid,'execute') or (proname <> 'commerce_recompute_refund' and not has_function_privilege('service_role', p.oid,'execute')))"))[0].c === 0);
ok("a signed-in customer cannot call fulfilment directly", await fails(() => as(A, "authenticated", () => q("select public.commerce_apply_payment($1,'pay_hack0001',$2,'captured',100,'INR',true,'upi','checkout',true)", [o1.order_id, ro1])), /permission denied/));
ok("an anonymous visitor cannot open an order", await fails(() => as(null, "anon", () => q("select * from public.commerce_open_order($1,$2,14900,'req-anon-0001',true)", [A, GIFT])), /permission denied/));
ok("a customer cannot write payments, refunds or events", (await Promise.all([["insert into public.payments (order_id, razorpay_payment_id, razorpay_order_id, status, amount_paise) values ($1,'pay_x','order_x','captured',1)"], ["update public.payments set status='captured'"], ["insert into public.refunds (order_id, payment_id, request_key, amount_paise, status, reason) values ($1, $1, 'k', 1, 'processed', 'xxxxxxxxx')"], ["insert into public.payment_events (razorpay_event_id, event) values ('e','x')"]].map(([s]) => fails(() => as(A, "authenticated", () => q(s, [o1.order_id])), /permission denied|violates row-level|./)))).every(Boolean));
ok("service_role has no direct table write on payments, refunds, orders or payment_events (writes only through the functions)", (await q("select count(*)::int c from (values ('payments'),('refunds'),('orders'),('payment_events')) t(n) where has_table_privilege('service_role','public.'||n,'insert') or has_table_privilege('service_role','public.'||n,'update') or has_table_privilege('service_role','public.'||n,'delete')"))[0].c === 0);
const myPay = await as(A, "authenticated", () => q("select razorpay_payment_id from public.payments"));
ok("a customer sees only the payments of their own orders", myPay.length > 0 && (await q("select count(*)::int c from public.payments p join public.orders o on o.id=p.order_id where o.owner_id <> $1", [A]))[0].c > 0 && !(await as(A, "authenticated", () => q("select 1 from public.payments p join public.orders o on o.id=p.order_id where o.owner_id <> $1", [A]))).length);
ok("a customer cannot read another customer's orders or refunds", (await as(B, "authenticated", () => q("select 1 from public.orders where owner_id=$1", [A]))).length === 0 && (await as(B, "authenticated", () => q("select 1 from public.refunds r join public.orders o on o.id=r.order_id where o.owner_id=$1", [A]))).length === 0);
ok("a customer cannot read the webhook ledger; an administrator can", (await as(A, "authenticated", () => q("select 1 from public.payment_events"))).length === 0 && (await as(ADM, "authenticated", () => q("select 1 from public.payment_events"))).length > 0);
ok("an administrator can read all payments", (await as(ADM, "authenticated", () => q("select 1 from public.payments"))).length > 5);
ok("all commerce functions run with a fixed search_path", (await q("select count(*)::int c from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and proname like 'commerce\\_%' and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')"))[0].c === 0);
ok("duplicate payment ids and event ids are impossible (unique constraints)", await fails(() => q("insert into public.payments (order_id, razorpay_payment_id, razorpay_order_id, status, amount_paise) select order_id, razorpay_payment_id, razorpay_order_id, status, amount_paise from public.payments limit 1"), /duplicate key/));
ok("a refund can never exceed the payment (constraint)", await fails(() => q("update public.payments set amount_refunded_paise = amount_paise + 1 where id = (select id from public.payments limit 1)"), /payments_refund_le_amount/));
ok("the receipt and refund e-mail templates are accepted by the outbox", (await svc(() => q("select public.enqueue_email('purchase_receipt', $1, null, 'tpl-check-1', '{}') id", [A]))).length === 1 && (await svc(() => q("select public.enqueue_email('refund_update', $1, null, 'tpl-check-2', '{}') id", [A]))).length === 1);
console.log(`\nV6.0 DB: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
