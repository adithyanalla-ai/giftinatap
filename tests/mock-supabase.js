/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * LOCAL MOCK of the few Supabase Auth/REST endpoints the app calls. It is NOT Supabase: it exists so browser tests can exercise the real
 * Next.js server code (middleware, /api/me, adminAccess) and the real client code against predictable data.
 * Its REST layer deliberately behaves like an administrator's row-level-security grant: when a query carries NO owner filter it returns
 * every row, so any customer screen that forgets to filter by owner shows other people's data and the tests fail.
 * Every identity here is synthetic and the password is never checked beyond being non-empty.
 */
const http = require("http");
const commerce = require("./mock-commerce");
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
  pack_workspaces: [], pack_workspace_gifts: [], user_roles: [], payments: [], refunds: [], payment_events: [],
  gift_versions: [], gift_media: [], responses: [], email_outbox: [], gift_version_assets: [], media_assets: [], audit_logs: [],
};
const STORE = new Map(); // storage objects: path -> { type, buf }
const V591 = process.env.MOCK_V591 !== "0";
const state = { revoked: false, hits: [] };
const PROFILES = {}; // per-user profile edits (display_name, full_name); starts from the synthetic names
let seq = 0; const uid = () => `9${String(++seq).padStart(7, "0")}-0000-4000-8000-${String(Date.now()).slice(-12).padStart(12, "0")}`;
let lastTick = 0; const tick = () => { lastTick = Math.max(Date.now(), lastTick + 1); return new Date(lastTick).toISOString(); };
// MOCKED mirror of migration 0013 trigger gifts_strip_audio: legacy music/audio is dropped on every write.
const stripAudio = (c) => { if (!c || typeof c !== "object") return c; const o = { ...c }; delete o.musicUrl; if (Array.isArray(o.media)) { const v = o.media.filter((m) => m && m.kind === "video"); if (v.length) o.media = v; else delete o.media; } return o; };
const send = (res, code, body, extra = {}) => { res.writeHead(code, { "content-type": "application/json", ...extra }); res.end(body === undefined ? "" : JSON.stringify(body)); };
const userOf = (req) => { const m = /Bearer mock\.([0-9a-f-]+)/.exec(req.headers.authorization || ""); return m ? byId[m[1]] : null; };
const session = (u) => ({ access_token: `mock.${u.id}`, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: `refresh.${u.id}`, user: { id: u.id, aud: "authenticated", role: "authenticated", email: u.email, email_confirmed_at: iso(1000), app_metadata: {}, user_metadata: {}, created_at: iso(2000) } });

http.createServer((req, res) => {
  res.setHeader("access-control-allow-origin", req.headers.origin || "*");
  res.setHeader("access-control-allow-headers", "*"); res.setHeader("access-control-allow-methods", "GET,POST,PATCH,DELETE,OPTIONS,HEAD"); res.setHeader("access-control-expose-headers", "content-range");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  const url = new URL(req.url, "http://x"); const p = url.pathname;
  const chunks = []; req.on("data", (c) => chunks.push(c)); req.on("end", () => {
    const rawBuf = Buffer.concat(chunks); const raw = rawBuf.toString("utf8");
    const svc = /sb_secret_mock/.test(String(req.headers.apikey || "")) || /Bearer sb_secret_mock/.test(String(req.headers.authorization || ""));
    if (p === "/__mock/revoke") { state.revoked = url.searchParams.get("on") !== "0"; return send(res, 200, { revoked: state.revoked }); }
    if (p === "/__mock/gifts") return send(res, 200, T.gifts);
    if (p === "/__mock/workspaces") return send(res, 200, { workspaces: T.pack_workspaces, links: T.pack_workspace_gifts });
    if (p === "/__mock/profiles") return send(res, 200, PROFILES);
    if (p === "/__mock/hits") return send(res, 200, state.hits.splice(0));
    if (p === "/__mock/entitlements") return send(res, 200, T.entitlements);
    if (p === "/__mock/state") return send(res, 200, { versions: T.gift_versions.length, responses: T.responses.length, outbox: T.email_outbox.length, objects: STORE.size });
    if (p === "/__mock/grant") { // stands in for the service-only grant_test_entitlement function (waived, capped at 3 per account, reason required)
      const user = U[url.searchParams.get("user") || "cust"]; const tpl = url.searchParams.get("template") || "little-memories";
      if (!user) return send(res, 400, { message: "unknown user" });
      if (T.entitlements.filter((e) => e.owner_id === user.id && e.test_grant).length >= 3) return send(res, 400, { code: "P0001", message: "test grant cap reached" });
      const e = { id: uid(), owner_id: user.id, status: "unused", template_id: tpl, gift_id: null, test_grant: true }; T.entitlements.push(e); return send(res, 200, e);
    }
    if (p.startsWith("/storage/v1/")) {
      const sp = p.slice(12); const u0 = userOf(req);
      if (sp === "bucket") return send(res, 200, [{ name: "gift-media", public: false }, { name: "media-library", public: false }]);
      let m = /^object\/sign\/([\w-]+)\/(.+)$/.exec(sp);
      if (m && req.method === "GET") { const o = STORE.get(decodeURIComponent(m[2])); if (!o || url.searchParams.get("token") !== "mocktoken") return send(res, 404, { message: "not found" }); res.writeHead(200, { "content-type": o.type, "cache-control": "no-store" }); return res.end(o.buf); }
      m = /^object\/sign\/([\w-]+)$/.exec(sp);
      if (m && req.method === "POST") { if (!svc && !u0) return send(res, 401, { message: "JWT required" }); let b = {}; try { b = JSON.parse(raw); } catch {} return send(res, 200, (b.paths || []).map((x) => STORE.has(x) ? { error: null, path: x, signedURL: `/object/sign/${m[1]}/${x.split("/").map(encodeURIComponent).join("/")}?token=mocktoken` } : { error: "Object not found", path: x, signedURL: null })); }
      m = /^object\/([\w-]+)\/(.+)$/.exec(sp);
      if (m && req.method === "POST") { if (!u0 && !svc) return send(res, 401, { message: "JWT required" }); const path = decodeURIComponent(m[2]); if (!svc && !path.startsWith(u0.id + "/")) return send(res, 403, { statusCode: "403", message: "new row violates row-level security policy" }); STORE.set(path, { type: req.headers["content-type"] || "application/octet-stream", buf: rawBuf, owner: u0 && u0.id }); return send(res, 200, { Key: m[1] + "/" + path }); }
      m = /^object\/([\w-]+)$/.exec(sp);
      if (m && req.method === "DELETE") { let b = {}; try { b = JSON.parse(raw); } catch {} for (const x of b.prefixes || []) STORE.delete(x); return send(res, 200, []); }
      return send(res, 404, { message: "mock: storage endpoint not implemented" });
    }
    if (p === "/auth/v1/token") { let b = {}; try { b = JSON.parse(raw || "{}"); } catch {} const u = byEmail[String(b.email || "").toLowerCase()]; return u && b.password ? send(res, 200, session(u)) : send(res, 400, { error: "invalid_grant", error_description: "Invalid login credentials" }); }
    if (p === "/auth/v1/user") { const u = userOf(req); return u ? send(res, 200, session(u).user) : send(res, 401, { msg: "bad jwt" }); }
    if (p === "/auth/v1/logout") return send(res, 204);
    if (p === "/auth/v1/health") return send(res, 200, { status: "ok" });
    if (p.startsWith("/rest/v1/rpc/")) {
      const u = userOf(req) || (svc ? { id: "svc", email: "service", roles: [] } : null); if (!u) return send(res, 401, { message: "JWT required" });
      const fn = p.slice(13); let b = {}; try { b = JSON.parse(raw || "{}"); } catch {}
      state.hits.push({ table: `rpc:${fn}`, q: "", who: u.email });
      if (fn === "my_media_usage") return send(res, 200, { used: 0, quota: 524288000, library_bytes: 0, gift_photo_bytes: 0, assets: 0, max_assets: 200, by_kind: {} });   // MOCK: empty library
      if (svc) {
        if (fn === "publish_gift_with_entitlement") {
          const g = T.gifts.find((x) => x.id === b.p_gift); const e = T.entitlements.find((x) => x.id === b.p_entitlement);
          if (!g || !e) return send(res, 400, { code: "P0001", message: "not found" });
          if (e.owner_id !== g.owner_id || e.template_id !== g.template_id) return send(res, 400, { code: "P0001", message: "entitlement does not match" });
          if (g.slug && g.slug !== b.p_slug) return send(res, 400, { code: "P0001", message: "a published gift keeps its link" });
          if (e.status === "consumed" && e.gift_id !== g.id) return send(res, 400, { code: "P0001", message: "entitlement already used" });
          const media = T.gift_media.filter((m) => m.gift_id === g.id).map((m) => m.storage_path);
          for (const ph of (g.content.photos || [])) if (ph.path && !media.includes(ph.path)) return send(res, 400, { code: "P0001", message: "media is not available" });
          const ver = { id: uid(), gift_id: g.id, template_id: g.template_id, content: JSON.parse(JSON.stringify(g.content)), created_at: new Date().toISOString(), n: T.gift_versions.filter((v) => v.gift_id === g.id).length + 1 };
          T.gift_versions.push(ver); Object.assign(e, { status: "consumed", gift_id: g.id }); Object.assign(g, { status: "published", slug: b.p_slug, published_at: new Date().toISOString(), published_version_id: ver.id, entitlement_id: e.id, updated_at: tick() });
          return send(res, 200, null);
        }
        if (fn === "unpublish_gift") { const g = T.gifts.find((x) => x.id === b.p_gift); if (!g || g.status !== "published") return send(res, 400, { code: "P0001", message: "gift is not published" }); g.status = "unpublished"; T.audit_logs.push({ action: "gift.unpublish", entity_id: g.id, actor_id: b.p_actor }); return send(res, 200, null); }
        if (fn === "enqueue_email") { const ex = T.email_outbox.find((x) => x.dedupe_key === b.p_dedupe); if (ex) return send(res, 200, null); const r = { id: uid(), template: b.p_template, recipient_user_id: b.p_user, enquiry_id: b.p_enquiry, dedupe_key: b.p_dedupe, payload: b.p_payload, status: "pending", created_at: new Date().toISOString() }; T.email_outbox.push(r); return send(res, 200, r.id); }
        if (fn === "record_heartbeat") return send(res, 200, null);
        if (fn.startsWith("commerce_")) return commerce(fn, b, T, { uid, send, res });
      }
      const isAdmin = !state.revoked && u.roles.includes("admin");
      if (fn === "admin_customers_page") {
        if (!isAdmin) return send(res, 400, { code: "P0001", message: "not available" });
        const s2 = String(b.p_search || "").toLowerCase();
        const mask = (e) => e[0] + "*".repeat(Math.max(Math.min(e.indexOf("@") - 1, 6), 1)) + e.slice(e.indexOf("@"));
        let list = Object.values(U).filter((x) => !s2 || x.email.startsWith(s2) || (x.name || "").toLowerCase().includes(s2) || x.id.startsWith(s2));
        const total = list.length; list = list.slice(b.p_offset || 0, (b.p_offset || 0) + Math.min(b.p_limit || 25, 100));
        return send(res, 200, list.map((x) => ({ id: x.id, display_name: (PROFILES[x.id] || {}).display_name ?? x.name, email_masked: mask(x.email), email_confirmed: x.id !== U.noname.id, created_at: iso(5000), roles: ["customer", ...x.roles], gifts: T.gifts.filter((g) => g.owner_id === x.id).length, pack_workspaces: T.pack_workspaces.filter((w) => w.owner_id === x.id).length, total })));
      }
      if (fn === "admin_overview_counts") {
        if (!isAdmin) return send(res, 400, { code: "P0001", message: "not available" });
        const c = (st) => T.gifts.filter((g) => g.status === st).length;
        return send(res, 200, { customers: 4, verified: 3, unverified: 1, gifts_draft: c("draft"), gifts_archived: c("archived"), gifts_published: c("published"), gifts_unpublished: c("unpublished"), pack_workspaces: T.pack_workspaces.length, media_assets: 0, media_bytes: 0, orders: T.orders.length, orders_waived: 1, entitlements: T.entitlements.length, enquiries_7d: 0, outbox_waiting: 0 });
      }
      return send(res, 404, { message: "mock: rpc not implemented" });
    }
    if (p.startsWith("/rest/v1/")) {
      const u = userOf(req) || (svc ? { id: "svc", email: "service", roles: ["admin"] } : null); const table = p.slice(9);
      state.hits.push({ table, q: url.search, who: u && u.email, method: req.method });
      if (!u) return send(res, 401, { message: "JWT required" });
      const admin = svc || (!state.revoked && u.roles.includes("admin"));
      let rows;
      if (table === "profiles") rows = Object.values(U).map((x) => ({ id: x.id, created_at: iso(5000), ...(PROFILES[x.id] || { display_name: x.name, full_name: null }) }));
      else if (table === "user_roles") rows = state.revoked ? [] : u.roles.map((role) => ({ user_id: u.id, role }));
      else if (T[table]) rows = T[table];
      else return send(res, 200, []);
      const filters = [...url.searchParams].filter(([k]) => !["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k));
      const match = (r) => filters.every(([k, v]) => { let m = /^eq\.(.+)$/.exec(v); if (m) return String(r[k]) === m[1]; m = /^in\.\((.*)\)$/.exec(v); if (m) return m[1].split(",").map((x) => x.replace(/^"|"$/g, "")).includes(String(r[k])); m = /^neq\.(.+)$/.exec(v); if (m) return String(r[k]) !== m[1]; m = /^like\.(.+)$/.exec(v); if (m) return new RegExp("^" + m[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*") + "$").test(String(r[k])); m = /^gte\.(.+)$/.exec(v); if (m) return String(r[k]) >= m[1]; m = /^lt\.(.+)$/.exec(v); if (m) return String(r[k]) < m[1]; return true; });
      const own = (r) => admin || (table === "responses" ? (T.gifts.find((g) => g.id === r.gift_id) || {}).owner_id === u.id : false) || (table === "gift_versions" ? (T.gifts.find((g) => g.id === r.gift_id) || {}).owner_id === u.id : false) || !("owner_id" in r) || r.owner_id === u.id || (table === "profiles" && r.id === u.id) || table === "pack_workspace_gifts";
      const ret = /return=representation/.test(req.headers.prefer || "");
      const one = /pgrst\.object/.test(req.headers.accept || "");
      const err409 = (m) => send(res, 409, { code: "23505", message: `duplicate key value violates unique constraint "${m}"` });
      let body = null; try { body = raw ? JSON.parse(raw) : null; } catch {}
      if (req.method === "POST" && body && table !== "profiles") {
        const items = Array.isArray(body) ? body : [body]; const made = [];
        for (const it of items) {
          if ("owner_id" in it && !admin && it.owner_id !== u.id) return send(res, 403, { code: "42501", message: "new row violates row-level security policy" });
          if (table === "gifts") {
            if (it.content) it.content = stripAudio(it.content);
            if (it.client_draft_id && T.gifts.some((g) => g.owner_id === it.owner_id && g.client_draft_id === it.client_draft_id)) return err409("gifts_client_draft_uidx");
            made.push(Object.assign({ id: uid(), slug: null, status: "draft", expires_at: null, published_at: null, client_draft_id: null, created_at: new Date().toISOString(), updated_at: tick() }, it)); T.gifts.push(made[made.length - 1]);
          } else if (table === "pack_workspaces") {
            if (it.client_pack_id && T.pack_workspaces.some((w) => w.owner_id === it.owner_id && w.client_pack_id === it.client_pack_id)) return err409("pack_workspaces_client_uidx");
            made.push(Object.assign({ id: uid(), client_pack_id: null, created_at: new Date().toISOString(), updated_at: tick() }, it)); T.pack_workspaces.push(made[made.length - 1]);
          } else if (table === "pack_workspace_gifts") {
            const ex = T.pack_workspace_gifts.find((g) => g.workspace_id === it.workspace_id && g.slot === it.slot);
            if (ex) Object.assign(ex, it); else T.pack_workspace_gifts.push(it); made.push(it);
          } else if (table === "gift_media") {
            const g = T.gifts.find((x) => x.id === it.gift_id); if (!g || (!admin && g.owner_id !== u.id)) return send(res, 403, { code: "42501", message: "new row violates row-level security policy" });
            const ex = T.gift_media.find((m) => m.gift_id === it.gift_id && m.storage_path === it.storage_path); if (ex) Object.assign(ex, it); else T.gift_media.push({ id: uid(), created_at: new Date().toISOString(), ...it }); made.push(it);
          } else if (table === "responses") {
            if (!svc) return send(res, 403, { code: "42501", message: "new row violates row-level security policy" });
            if (T.responses.some((r) => r.gift_id === it.gift_id && r.dedupe_key === it.dedupe_key)) return err409("responses_dedupe_uidx");
            const row = { id: uid(), created_at: new Date().toISOString(), ...it }; T.responses.push(row); made.push(row);
          } else if (table === "email_outbox") { if (!svc) return send(res, 403, { message: "denied" }); T.email_outbox.push({ id: uid(), status: "pending", created_at: new Date().toISOString(), ...it }); made.push(it);
          } else return send(res, 200, []);
        }
        return send(res, 201, one ? made[0] : made);
      }
      if (req.method === "PATCH" && body) {
        if (table === "gifts" && body.content) body.content = stripAudio(body.content);
        const hit = rows.filter((r) => match(r) && own(r));
        if (table === "gifts" && !admin && (body.status === "published" || "slug" in body || "published_version_id" in body)) return send(res, 403, { code: "42501", message: "permission denied for column" });
        for (const r of hit) { if (table === "gifts" && r.status === "published" && body.content) continue; Object.assign(r, body); if (table === "gifts" || table === "pack_workspaces") r.updated_at = tick(); if (table === "profiles") PROFILES[r.id] = { display_name: r.display_name, full_name: r.full_name ?? null }; }
        const done = hit.filter((r) => !(table === "gifts" && r.status === "published" && body.content));
        return send(res, 200, ret ? done : []);
      }
      if (req.method === "DELETE") { const hit = rows.filter((r) => match(r) && own(r)); if (T[table]) T[table] = T[table].filter((r) => !hit.includes(r)); return send(res, 200, ret ? hit : []); }
      rows = rows.filter(match);
      if (!admin && ["entitlements", "gift_media", "responses", "gift_versions", "email_outbox"].includes(table)) rows = rows.filter((r) => table !== "email_outbox" && ((table === "responses" || table === "gift_versions") ? (T.gifts.find((g) => g.id === r.gift_id) || {}).owner_id === u.id : own(r))); // row-level security stand-in for the V5.9.1 tables
      const ord = url.searchParams.get("order"); if (ord) { const [col, dir] = ord.split("."); rows = [...rows].sort((a, b) => (String(a[col]) < String(b[col]) ? -1 : 1) * (dir === "desc" ? -1 : 1)); }
      const total = rows.length;
      const off = Number(url.searchParams.get("offset") || 0), lim = url.searchParams.get("limit"); rows = rows.slice(off, lim ? off + Number(lim) : undefined);
      const sel = url.searchParams.get("select") || "";
      if (table === "pack_workspaces" && /pack_workspace_gifts\(/.test(sel)) rows = rows.map((w) => ({ ...w, pack_workspace_gifts: T.pack_workspace_gifts.filter((g) => g.workspace_id === w.id).map((g) => ({ ...g, gifts: T.gifts.find((x) => x.id === g.gift_id) || null })) }));
      const hdr = { "content-range": `${total ? off : "*"}-${Math.max(0, off + rows.length - 1)}/${total}` };
      if (req.method === "HEAD") { res.writeHead(200, hdr); return res.end(); }
      if (one) return rows[0] ? send(res, 200, rows[0], hdr) : send(res, 406, { message: "no rows" });
      return send(res, 200, rows, hdr);
    }
    send(res, 404, { message: "mock: not implemented" });
  });
}).listen(3998, "127.0.0.1", () => console.log("mock supabase on 3998"));
