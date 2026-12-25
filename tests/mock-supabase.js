/**
 * LOCAL MOCK of the few Supabase Auth/REST endpoints the app calls. It is NOT Supabase: it exists so browser tests can exercise the real
 * Next.js server code (middleware, /api/me, adminAccess) and the real client code against predictable data.
 * Its REST layer deliberately behaves like an administrator's row-level-security grant: when a query carries NO owner filter it returns
 * every row, so any customer screen that forgets to filter by owner shows other people's data and the tests fail.
 * Every identity here is synthetic and the password is never checked beyond being non-empty.
 */
const http = require("http");
const U = { cust: { id: "c0000000-0000-4000-8000-000000000001", email: "customer@mock.test", name: "Chitra Rao", roles: [] },
  dual: { id: "d0000000-0000-4000-8000-000000000002", email: "dual@mock.test", name: "Dev Menon", roles: ["admin"] },
  other: { id: "e0000000-0000-4000-8000-000000000003", email: "other@mock.test", name: "Olga Other", roles: [] },
  noname: { id: "f0000000-0000-4000-8000-000000000004", email: "noname@mock.test", name: null, roles: [] } };
const byId = Object.fromEntries(Object.values(U).map((u) => [u.id, u]));
const byEmail = Object.fromEntries(Object.values(U).map((u) => [u.email, u]));
const now = Date.now();
const iso = (m) => new Date(now - m * 60000).toISOString();
const content = { recipientName: "x", senderName: "y", photos: [] };
const T = {
  gifts: [
    { id: "a1000000-0000-4000-8000-000000000001", owner_id: U.cust.id, template_id: "royal-vows", name: "Chitra wedding gift", slug: null, status: "draft", content, expires_at: null, created_at: iso(500), updated_at: iso(30), published_at: null, client_draft_id: null },
    { id: "a1000000-0000-4000-8000-000000000002", owner_id: U.cust.id, template_id: "birthday-wonderland", name: "Chitra birthday gift", slug: "chitra-bday", status: "published", content, expires_at: null, created_at: iso(900), updated_at: iso(200), published_at: iso(190), client_draft_id: null },
    { id: "a2000000-0000-4000-8000-000000000003", owner_id: U.dual.id, template_id: "little-memories", name: "Dev personal memory gift", slug: null, status: "draft", content, expires_at: null, created_at: iso(300), updated_at: iso(60), published_at: null, client_draft_id: null },
    { id: "a3000000-0000-4000-8000-000000000004", owner_id: U.other.id, template_id: "royal-vows", name: "SECRET Olga private gift", slug: null, status: "draft", content, expires_at: null, created_at: iso(100), updated_at: iso(5), published_at: null, client_draft_id: null },
  ],
  orders: [
    { id: "b1000000-0000-4000-8000-000000000001", owner_id: U.cust.id, amount_paise: 0, currency: "INR", payment_status: "waived", razorpay_payment_id: null, created_at: iso(400), product_id: null, products: null, order_items: [], entitlements: [] },
    { id: "b3000000-0000-4000-8000-000000000003", owner_id: U.other.id, amount_paise: 99900, currency: "INR", payment_status: "paid", razorpay_payment_id: "pay_OTHER", created_at: iso(50), product_id: null, products: null, order_items: [], entitlements: [] },
  ],
  entitlements: [{ id: "en1", owner_id: U.other.id, status: "unused", template_id: "royal-vows", gift_id: null }],
  pack_workspaces: [], user_roles: [],
};
const state = { revoked: false, hits: [] };
const send = (res, code, body, extra = {}) => { res.writeHead(code, { "content-type": "application/json", ...extra }); res.end(body === undefined ? "" : JSON.stringify(body)); };
const userOf = (req) => { const m = /Bearer mock\.([0-9a-f-]+)/.exec(req.headers.authorization || ""); return m ? byId[m[1]] : null; };
const session = (u) => ({ access_token: `mock.${u.id}`, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: `refresh.${u.id}`, user: { id: u.id, aud: "authenticated", role: "authenticated", email: u.email, email_confirmed_at: iso(1000), app_metadata: {}, user_metadata: {}, created_at: iso(2000) } });

http.createServer((req, res) => {
  res.setHeader("access-control-allow-origin", req.headers.origin || "*");
  res.setHeader("access-control-allow-headers", "*"); res.setHeader("access-control-allow-methods", "GET,POST,PATCH,DELETE,OPTIONS,HEAD"); res.setHeader("access-control-expose-headers", "content-range");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  const url = new URL(req.url, "http://x"); const p = url.pathname;
  let raw = ""; req.on("data", (c) => (raw += c)); req.on("end", () => {
    if (p === "/__mock/revoke") { state.revoked = url.searchParams.get("on") !== "0"; return send(res, 200, { revoked: state.revoked }); }
    if (p === "/__mock/hits") return send(res, 200, state.hits.splice(0));
    if (p === "/auth/v1/token") { let b = {}; try { b = JSON.parse(raw || "{}"); } catch {} const u = byEmail[String(b.email || "").toLowerCase()]; return u && b.password ? send(res, 200, session(u)) : send(res, 400, { error: "invalid_grant", error_description: "Invalid login credentials" }); }
    if (p === "/auth/v1/user") { const u = userOf(req); return u ? send(res, 200, session(u).user) : send(res, 401, { msg: "bad jwt" }); }
    if (p === "/auth/v1/logout") return send(res, 204);
    if (p.startsWith("/rest/v1/")) {
      const u = userOf(req); const table = p.slice(9);
      state.hits.push({ table, q: url.search, who: u && u.email });
      if (!u) return send(res, 401, { message: "JWT required" });
      let rows;
      if (table === "profiles") rows = [{ id: u.id, display_name: u.name }];
      else if (table === "user_roles") rows = state.revoked ? [] : u.roles.map((role) => ({ user_id: u.id, role }));
      else if (T[table]) rows = T[table];
      else return send(res, 200, []);
      for (const [k, v] of url.searchParams) { const m = /^eq\.(.+)$/.exec(v); if (m && !["select", "order", "limit"].includes(k)) rows = rows.filter((r) => String(r[k]) === m[1]); }
      const hdr = { "content-range": `0-${Math.max(0, rows.length - 1)}/${rows.length}` };
      if (req.method === "HEAD") { res.writeHead(200, hdr); return res.end(); }
      if (/pgrst\.object/.test(req.headers.accept || "")) return rows[0] ? send(res, 200, rows[0], hdr) : send(res, 406, { message: "no rows" });
      if (["POST", "PATCH", "DELETE"].includes(req.method)) return send(res, 200, rows.slice(0, 1), hdr);
      return send(res, 200, rows, hdr);
    }
    send(res, 404, { message: "mock: not implemented" });
  });
}).listen(3998, "127.0.0.1", () => console.log("mock supabase on 3998"));
