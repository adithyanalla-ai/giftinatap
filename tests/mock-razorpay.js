/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * LOCAL MOCK of the few Razorpay REST endpoints the server calls (orders, payments, refunds) plus control endpoints for browser tests.
 * It is NOT Razorpay. Basic auth is required (any key id starting rzp_test_), amounts are integers in paise, ids look like Razorpay's.
 * Control: POST /__mock/pay {order, status, amount?, currency?} creates a payment; GET /__mock/state; POST /__mock/fail {create:"none|500|timeout"}.
 */
const http = require("http");
const S = { orders: new Map(), payments: new Map(), refunds: [], n: 0, failCreate: "none", calls: [] };
const id = (p) => `${p}_MOCK${String(++S.n).padStart(9, "0")}`;
const send = (res, code, body) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
http.createServer((req, res) => {
  const url = new URL(req.url, "http://x"); const p = url.pathname; const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    let b = {}; try { b = JSON.parse(Buffer.concat(chunks).toString() || "{}"); } catch {}
    if (p === "/__mock/state") return send(res, 200, { orders: [...S.orders.values()], payments: [...S.payments.values()], refunds: S.refunds, calls: S.calls.length });
    if (p === "/__mock/reset") { S.orders.clear(); S.payments.clear(); S.refunds = []; S.failCreate = "none"; S.calls = []; return send(res, 200, { ok: true }); }
    if (p === "/__mock/fail") { S.failCreate = b.create || "none"; return send(res, 200, { ok: true }); }
    if (p === "/__mock/capture") { const x = S.payments.get(b.payment); if (!x) return send(res, 404, { error: "no payment" }); x.status = "captured"; x.captured = true; const o = S.orders.get(x.order_id); if (o && x.amount === o.amount) { o.status = "paid"; o.amount_paid = o.amount; } return send(res, 200, x); }
    if (p === "/__mock/pay") {
      const o = S.orders.get(b.order); if (!o) return send(res, 404, { error: "no order" });
      const status = b.status || "captured";
      const pay = { id: id("pay"), order_id: o.id, status, amount: b.amount ?? o.amount, currency: b.currency || "INR", captured: status === "captured", method: "upi", error_code: status === "failed" ? "BAD_REQUEST_ERROR" : null, error_description: status === "failed" ? "Payment failed" : null };
      S.payments.set(pay.id, pay); if (status === "captured" && pay.amount === o.amount) { o.status = "paid"; o.amount_paid = o.amount; } return send(res, 200, pay);
    }
    if (!/^Basic /.test(req.headers.authorization || "")) return send(res, 401, { error: { code: "BAD_REQUEST_ERROR", description: "Authentication failed" } });
    S.calls.push(req.method + " " + p);
    let m;
    if (req.method === "POST" && p === "/v1/orders") {
      if (S.failCreate === "500") return send(res, 500, { error: { code: "SERVER_ERROR", description: "oops" } });
      if (S.failCreate === "timeout") return; // never answers
      if (!Number.isInteger(b.amount) || b.amount < 100 || b.currency !== "INR") return send(res, 400, { error: { code: "BAD_REQUEST_ERROR", description: "bad amount" } });
      const o = { id: id("order"), entity: "order", amount: b.amount, amount_paid: 0, amount_due: b.amount, currency: "INR", receipt: b.receipt, status: "created", notes: b.notes || {} }; S.orders.set(o.id, o); return send(res, 200, o);
    }
    if (req.method === "GET" && p === "/v1/orders") return send(res, 200, { entity: "collection", items: [...S.orders.values()].filter((o) => !url.searchParams.get("receipt") || o.receipt === url.searchParams.get("receipt")) });
    if (req.method === "GET" && (m = /^\/v1\/orders\/([\w]+)\/payments$/.exec(p))) return send(res, 200, { entity: "collection", items: [...S.payments.values()].filter((x) => x.order_id === m[1]) });
    if (req.method === "GET" && (m = /^\/v1\/orders\/([\w]+)$/.exec(p))) { const o = S.orders.get(m[1]); return o ? send(res, 200, o) : send(res, 404, { error: { code: "BAD_REQUEST_ERROR", description: "not found" } }); }
    if (req.method === "GET" && (m = /^\/v1\/payments\/([\w]+)$/.exec(p))) { const x = S.payments.get(m[1]); return x ? send(res, 200, x) : send(res, 404, { error: { code: "BAD_REQUEST_ERROR", description: "not found" } }); }
    if (req.method === "POST" && (m = /^\/v1\/payments\/([\w]+)\/refund$/.exec(p))) { const r = { id: id("rfnd"), payment_id: m[1], amount: b.amount, status: "processed", notes: b.notes || {} }; S.refunds.push(r); return send(res, 200, r); }
    if (req.method === "GET" && (m = /^\/v1\/payments\/([\w]+)\/refunds$/.exec(p))) return send(res, 200, { entity: "collection", items: S.refunds.filter((r) => r.payment_id === m[1]) });
    send(res, 404, { error: { code: "BAD_REQUEST_ERROR", description: "mock: not implemented" } });
  });
}).listen(3997, "127.0.0.1", () => console.log("mock razorpay on 3997"));
