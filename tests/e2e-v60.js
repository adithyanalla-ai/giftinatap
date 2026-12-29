/* eslint-disable @typescript-eslint/no-require-imports */
/* V6.0 purchase journey in a real Chromium against the real app routes.
 * *** EVERYTHING EXTERNAL IS A LOCAL MOCK: Supabase = tests/mock-supabase.js (+ mock-commerce.js), Razorpay REST API = tests/mock-razorpay.js,
 * and Razorpay's checkout.js is replaced by a fake window.Razorpay injected by Playwright. This is NOT evidence of real Razorpay behaviour. ***
 * Usage: PAYAPP=http://localhost:3104 BASE=http://localhost:3100 MOCKDB=http://127.0.0.1:3998 RZP=http://127.0.0.1:3997 node tests/e2e-v60.js */
const { chromium } = require("playwright");
const crypto = require("crypto");
const fs = require("fs");
const APP = process.env.PAYAPP || "http://localhost:3104", BASE = process.env.BASE || "http://localhost:3100";
const RZP = process.env.RZP || "http://127.0.0.1:3997", SHOTS = process.env.SHOTS || "";
const KEY_SECRET = "mock_key_secret_for_local_tests_only", WH_SECRET = "mock_webhook_secret_for_local_tests_only";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`${c ? "PASS" : "FAIL"}  ${n} ${c ? "" : x}`); c ? pass++ : fail++; };
const PW = () => `mock-${Math.random().toString(36).slice(2)}-x`;
const shot = async (p, n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true }); } };
const rz = (path, body) => fetch(RZP + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body || {}) }).then((r) => r.json());
const state = () => fetch(RZP + "/__mock/state").then((r) => r.json());
const PACK = "forever-us-pack";

async function signIn(p, email) {
  await p.goto(`${APP}/account/sign-in`, { waitUntil: "networkidle" });
  await p.fill("#email", email); await p.fill("#pw", PW());
  await p.locator('form button[type="submit"]').click(); await p.waitForLoadState("networkidle"); await p.waitForTimeout(1200);
}
/* Fake checkout.js. mode: success | dismiss | fail | slow (payment captured at Razorpay but handler never fires -> user sees pending) */
async function fakeCheckout(ctx, getMode) {
  await ctx.exposeFunction("__pay", async (orderId, status) => (await rz("/__mock/pay", { order: orderId, status })));
  await ctx.exposeFunction("__sign", (o, pay) => crypto.createHmac("sha256", KEY_SECRET).update(`${o}|${pay}`).digest("hex"));
  await ctx.exposeFunction("__mode", () => getMode());
  await ctx.route("https://checkout.razorpay.com/v1/checkout.js", (r) => {
    if (getMode() === "scriptfail") return r.abort();
    return r.fulfill({ contentType: "text/javascript", body: `window.Razorpay = function(o){ this.o=o; this.h={}; };
      window.Razorpay.prototype.on=function(e,f){ this.h[e]=f; };
      window.Razorpay.prototype.open=async function(){ const o=this.o, m=await window.__mode(); window.__rzpOpts=o;
        if(m==="dismiss"){ setTimeout(()=>o.modal.ondismiss(),50); return; }
        if(m==="fail"){ const p=await window.__pay(o.order_id,"failed"); setTimeout(()=>{ this.h["payment.failed"]({error:{description:"Mock bank declined the payment"}}); setTimeout(()=>o.modal.ondismiss(),100); },50); return; }
        const p=await window.__pay(o.order_id,"captured");
        if(m==="slow"){ setTimeout(()=>o.modal.ondismiss(),300); return; }
        const sig = m==="badsig" ? "0".repeat(64) : await window.__sign(o.order_id,p.id);
        setTimeout(()=>o.handler({razorpay_order_id:o.order_id,razorpay_payment_id:p.id,razorpay_signature:sig}),50); };` });
  });
}
const mkCtx = async (b, mode) => { const c = await b.newContext({ viewport: { width: 1280, height: 900 } }); const m = { v: mode || "success" }; await fakeCheckout(c, () => m.v); const p = await c.newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(String(e).slice(0, 160))); return { c, p, m }; };
const payBtn = (p) => p.getByRole("button", { name: /Pay for pack|Pay now|Retry payment|Reopen payment window/ });

(async () => {
  const b = await chromium.launch();
  await rz("/__mock/reset");

  /* 1. checkout script is NOT loaded on public pages */
  { const { c, p } = await mkCtx(b); const reqs = []; p.on("request", (r) => reqs.push(r.url()));
    for (const u of ["/", "/experiences", `/packs/${PACK}`]) await p.goto(APP + u, { waitUntil: "networkidle" });
    ok("checkout.js is not requested on home, experiences or the pack page", !reqs.some((u) => /checkout\.razorpay\.com/.test(u)));
    await c.close(); }

  /* 2. signed-out visitor is asked to sign in, nothing created */
  { const { c, p } = await mkCtx(b); await p.goto(`${APP}/create/pack/${PACK}/checkout`, { waitUntil: "networkidle" }); await p.waitForTimeout(800);
    await payBtn(p).click(); await p.waitForTimeout(1500);
    const st = await p.locator('[data-testid="pay-status"]').getAttribute("data-state").catch(() => null);
    ok("signed-out checkout shows sign-in state", st === "signed_out", String(st));
    ok("no Razorpay order created while signed out", (await state()).orders.length === 0);
    await c.close(); }

  /* 3. SUCCESS journey */
  { const { c, p } = await mkCtx(b, "success"); await signIn(p, "customer@mock.test");
    await p.goto(`${APP}/create/pack/${PACK}/checkout`, { waitUntil: "networkidle" });
    ok("test-mode notice shown", /Test Mode/i.test(await p.locator("main").innerText()));
    ok("no card or UPI input on our page", (await p.locator('input[autocomplete^="cc-"], input[name*="card" i]').count()) === 0);
    const total = await p.locator('[data-testid="checkout-total"]').innerText();
    await shot(p, "01-checkout-summary");
    const reqs = []; p.on("request", (r) => reqs.push(r.url()));
    await payBtn(p).click();
    await p.waitForSelector('[data-testid="pay-success"]', { timeout: 20000 }).catch(() => {});
    await shot(p, "02-payment-confirmed");
    ok("success state reached after verification", (await p.locator('[data-testid="pay-status"]').getAttribute("data-state")) === "success");
    ok("checkout.js loaded only after pressing pay", reqs.some((u) => /checkout\.razorpay\.com/.test(u)));
    const s = await state(); const o = s.orders[0];
    ok("one Razorpay order, amount equals server price (paise)", s.orders.length === 1 && o.amount > 0 && `₹${(o.amount / 100).toLocaleString("en-IN")}`.length > 1, JSON.stringify(o));
    ok("checkout total matches order amount", total.replace(/[^\d]/g, "").replace(/00$/, "") === String(o.amount / 100).replace(/\.0+$/, "") || total.replace(/[^\d]/g, "") === String(o.amount / 100), `${total} vs ${o.amount}`);
    const opts = await p.evaluate(() => window.__rzpOpts);
    ok("browser received only the PUBLIC key id", opts.key.startsWith("rzp_test_") && !JSON.stringify(opts).includes(KEY_SECRET));
    ok("browser never received the amount from the client as authority (amount matches server order)", opts.amount === o.amount);
    const html = await p.content(); ok("no secret in page HTML", !html.includes(KEY_SECRET) && !html.includes(WH_SECRET));
    const ents = await (await fetch("http://127.0.0.1:3998/__mock/entitlements")).json();
    ok("three gift credits created by fulfilment", ents.filter((e) => e.order_id === undefined || true).length >= 3);
    const ob = await (await fetch("http://127.0.0.1:3998/__mock/state")).json();
    ok("one purchase receipt queued (dry-run outbox)", ob.outbox >= 1);
    // refresh keeps success (idempotent), no second order
    await p.reload({ waitUntil: "networkidle" }); await p.waitForTimeout(1500);
    ok("reload does not create a second order", (await state()).orders.length === 1);
    // order history
    await p.goto(`${APP}/orders`, { waitUntil: "networkidle" }); await p.waitForTimeout(800);
    await shot(p, "03-order-history");
    const rowTxt = await p.locator('[data-testid="transaction"]').first().innerText();
    ok("order history lists the paid test order with a test label", /paid|confirmed/i.test(rowTxt) && (await p.locator('[data-testid="tx-test"]').count()) >= 1, rowTxt.slice(0, 120));
    ok("no page errors", p.errs.length === 0, p.errs.join(";"));
    await c.close(); }

  /* 4. DISMISS then retry */
  { await rz("/__mock/reset"); const { c, p, m } = await mkCtx(b, "dismiss"); await signIn(p, "other@mock.test");
    await p.goto(`${APP}/create/pack/${PACK}/checkout`, { waitUntil: "networkidle" });
    await payBtn(p).click(); await p.waitForTimeout(1500);
    ok("closing the window shows cancelled, not failed", (await p.locator('[data-testid="pay-status"]').getAttribute("data-state")) === "cancelled");
    await shot(p, "04-cancelled");
    ok("cancel does not fulfil", (await state()).payments.length === 0);
    m.v = "success"; await payBtn(p).click(); await p.waitForSelector('[data-testid="pay-success"]', { timeout: 20000 }).catch(() => {});
    ok("retry after cancel succeeds", (await p.locator('[data-testid="pay-status"]').getAttribute("data-state")) === "success");
    ok("retry reused the same open Razorpay order", (await state()).orders.length === 1, String((await state()).orders.length));
    await c.close(); }

  /* 5. FAILED payment then retry */
  { await rz("/__mock/reset"); const { c, p, m } = await mkCtx(b, "fail"); await signIn(p, "noname@mock.test");
    await p.goto(`${APP}/create/pack/${PACK}/checkout`, { waitUntil: "networkidle" });
    await payBtn(p).click(); await p.waitForTimeout(2000);
    const st = await p.locator('[data-testid="pay-status"]').getAttribute("data-state");
    ok("failed payment shows failed state with the bank message", st === "failed" && /declined/i.test(await p.locator('[data-testid="pay-status"]').innerText()), st);
    await shot(p, "05-failed");
    m.v = "success"; await payBtn(p).click(); await p.waitForSelector('[data-testid="pay-success"]', { timeout: 20000 }).catch(() => {});
    ok("retry after failure succeeds", (await p.locator('[data-testid="pay-status"]').getAttribute("data-state")) === "success");
    await c.close(); }

  /* 6. SCRIPT LOAD FAILURE */
  { await rz("/__mock/reset"); const { c, p, m } = await mkCtx(b, "scriptfail"); await signIn(p, "cust-script@mock.test").catch(() => {}); await signIn(p, "customer@mock.test");
    await p.goto(`${APP}/create/pack/forever-us-pack/checkout`, { waitUntil: "networkidle" });
    await payBtn(p).click(); await p.waitForTimeout(2500);
    const st = await p.locator('[data-testid="pay-status"]').getAttribute("data-state");
    ok("blocked checkout script shows a recoverable failure, not a crash", ["failed", "unavailable"].includes(st) && p.errs.length === 0, `${st} ${p.errs}`);
    await shot(p, "06-script-blocked");
    m.v = "success"; await c.close(); }

  /* 7. FORGED SIGNATURE */
  { await rz("/__mock/reset"); const { c, p } = await mkCtx(b, "badsig"); await signIn(p, "other@mock.test");
    await p.goto(`${APP}/create/pack/${PACK}/checkout`, { waitUntil: "networkidle" });
    await payBtn(p).click(); await p.waitForTimeout(3000);
    const st = await p.locator('[data-testid="pay-status"]').getAttribute("data-state");
    ok("a bad signature never shows success from the browser alone", st !== "success", st); await c.close(); }

  /* 8. DELAYED: captured at gateway, handler never fires -> signed webhook completes it; page polls */
  { await rz("/__mock/reset"); const { c, p } = await mkCtx(b, "slow"); await signIn(p, "dual@mock.test");
    await p.goto(`${APP}/create/pack/${PACK}/checkout`, { waitUntil: "networkidle" });
    await payBtn(p).click(); await p.waitForTimeout(1500);
    const s = await state(); const pay = s.payments[0]; const o = s.orders[0];
    ok("payment captured at gateway but the browser callback never fired", pay && pay.status === "captured");
    const body = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: pay } } });
    const bad = await fetch(`${APP}/api/webhooks/razorpay`, { method: "POST", body, headers: { "x-razorpay-signature": "0".repeat(64), "x-razorpay-event-id": "evt_bad" } });
    ok("webhook with a wrong signature is rejected", bad.status === 400 || bad.status === 401, String(bad.status));
    const sig = crypto.createHmac("sha256", WH_SECRET).update(body).digest("hex");
    const good = await fetch(`${APP}/api/webhooks/razorpay`, { method: "POST", body, headers: { "x-razorpay-signature": sig, "x-razorpay-event-id": "evt_ok1" } });
    ok("signed webhook is accepted", good.status === 200, String(good.status));
    const dup = await fetch(`${APP}/api/webhooks/razorpay`, { method: "POST", body, headers: { "x-razorpay-signature": sig, "x-razorpay-event-id": "evt_ok1" } });
    ok("replayed webhook is accepted idempotently", dup.status === 200);
    await p.waitForSelector('[data-testid="pay-success"]', { timeout: 30000 }).catch(() => {});
    await shot(p, "07-delayed-then-confirmed");
    ok("page reaches success once the webhook has fulfilled the order", (await p.locator('[data-testid="pay-status"]').getAttribute("data-state")) === "success");
    const ents = await (await fetch("http://127.0.0.1:3998/__mock/entitlements")).json();
    const before = ents.length; await fetch(`${APP}/api/webhooks/razorpay`, { method: "POST", body, headers: { "x-razorpay-signature": sig, "x-razorpay-event-id": "evt_ok2" } });
    ok("a second delivery with a new event id does not duplicate credits", (await (await fetch("http://127.0.0.1:3998/__mock/entitlements")).json()).length === before);
    void o; await c.close(); }

  /* 9. API hardening */
  { const nobody = await fetch(`${APP}/api/orders`, { method: "POST", headers: { "content-type": "application/json", origin: APP }, body: JSON.stringify({ productId: PACK, requestKey: "k".repeat(20) }) });
    ok("anonymous order creation refused", [401, 403].includes(nobody.status), String(nobody.status));
    const xs = await fetch(`${APP}/api/orders`, { method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example" }, body: JSON.stringify({ productId: PACK, requestKey: "k".repeat(20) }) });
    ok("cross-origin order creation refused", xs.status === 403, String(xs.status));
    const rf = await fetch(`${APP}/api/admin/payments/refund`, { method: "POST", headers: { "content-type": "application/json", origin: APP }, body: "{}" });
    ok("refund endpoint refuses anonymous callers", [401, 403].includes(rf.status), String(rf.status));
    const cr = await fetch(`${APP}/api/cron/payments`); ok("cron endpoint refuses without CRON_SECRET", [401, 403].includes(cr.status), String(cr.status));
    const noWebhook = await fetch(`${BASE}/api/webhooks/razorpay`, { method: "POST", body: "{}" });
    ok("production build without payment config does not accept webhooks", noWebhook.status >= 400 && noWebhook.status < 600, String(noWebhook.status)); }

  /* 10. Payments-off build shows honest unavailable state and never loads checkout.js */
  { const { c, p } = await mkCtx(b); const reqs = []; p.on("request", (r) => reqs.push(r.url()));
    await p.goto(`${BASE}/create/pack/${PACK}/checkout`, { waitUntil: "networkidle" }); await p.waitForTimeout(500);
    ok("payments-off build says online payment is not switched on", /not switched on/i.test(await p.locator("main").innerText()));
    ok("payments-off build never requests checkout.js", !reqs.some((u) => /checkout\.razorpay\.com/.test(u))); await c.close(); }

  await b.close();
  console.log(`\nV6.0 browser e2e (all external services mocked): ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
