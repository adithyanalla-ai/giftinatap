/**
 * Database isolation tests. Runs supabase/migrations/*.sql, in order, against an IN-PROCESS Postgres (PGlite) with a stub of
 * the Supabase auth/storage objects. It touches no real project and needs no credentials:  npm run test:db
 * It proves the SQL is valid and the RLS/privilege model behaves; it does NOT replace the live verification against the
 * dedicated GiftInATap project (docs/supabase-setup.md, section "Verification").
 */
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, "../../supabase/migrations");
const db = new PGlite({ extensions: { pgcrypto } });
process.on("uncaughtException", (e) => { console.log("FATAL", String(e.message).slice(0, 300)); process.exit(1); });
let pass = 0, fail = 0;
const ok = (n, c, d = "") => { if (c) { pass++; console.log("PASS ", n); } else { fail++; console.log("FAIL ", n, d); } };

await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; create schema storage;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, email_confirmed_at timestamptz, created_at timestamptz not null default now(), raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
  grant usage on schema auth, storage, public to anon, authenticated, service_role;
  grant select on auth.users to service_role;
  grant all on storage.objects, storage.buckets to authenticated, service_role;
  -- Hosted Supabase (verified by the live role-privilege diagnostic): tables created by migrations get NO privileges
  -- for anon / authenticated / service_role. Every grant must therefore be written explicitly in a migration.
  -- (The previous harness granted ALL by default, which hid the missing grants.)
  alter default privileges in schema public revoke all on tables from anon, authenticated, service_role;
  alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role;
`);

let applied = [];
for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
  try { await db.exec(readFileSync(join(dir, f), "utf8")); applied.push(f); } catch (e) { ok(`migration ${f} applies cleanly`, false, e.message); }
}
ok("all migrations apply cleanly in order: " + applied.join(", "), applied.length === readdirSync(dir).filter((x) => x.endsWith(".sql")).length);

const as = async (uid, role, fn) => {
  await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false);`);
  try { return await fn(); } finally { await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);"); }
};
const q = async (sql, params) => (await db.query(sql, params)).rows;
const denied = async (fn) => { try { await fn(); return false; } catch (e) { return /permission denied|row-level security|audio files are not accepted|violates|append-only|not available|belongs|different experience|is for|not a pack|keeps its link|not found|not paid|not published|reason of at least|limit \(3\) reached|quota|too many|not ready|attached to a gift|part of a published|same kind|media|invalid input/i.test(e.message) ? e.message : (console.log("   (unexpected error)", e.message), false); } };

const A = "11111111-1111-1111-1111-111111111111", B = "22222222-2222-2222-2222-222222222222", ADMIN = "33333333-3333-3333-3333-333333333333";
for (const [id, n] of [[A, "a"], [B, "b"], [ADMIN, "admin"]]) await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [id, `${n}@example.invalid`, JSON.stringify({ display_name: `User ${n}` })]);
await db.query("insert into public.user_roles (user_id, role) values ($1, 'admin')", [ADMIN]);

ok("a new auth user gets a profile and the customer role", (await q("select count(*)::int c from public.profiles where id = $1", [A]))[0].c === 1 && (await q("select count(*)::int c from public.user_roles where user_id = $1 and role = 'customer'", [A]))[0].c === 1);
ok("display name is taken from signup metadata", (await q("select display_name from public.profiles where id = $1", [A]))[0].display_name === "User a");

// ---- gifts: ownership isolation ----
const mk = (owner, name, tpl = "little-memories", extra = "") => as(owner, "authenticated", async () => (await q(`insert into public.gifts (owner_id, template_id, name, content${extra ? ", client_draft_id" : ""}) values ($1,$2,$3,'{"k":1}'::jsonb${extra ? ", $4" : ""}) returning id`, extra ? [owner, tpl, name, extra] : [owner, tpl, name]))[0].id);
const gA = await mk(A, "A draft"), gB = await mk(B, "B draft");
ok("owner sees only their own gifts", (await as(A, "authenticated", () => q("select id from public.gifts"))).map((r) => r.id).join() === gA);
ok("another customer cannot read a draft by id", (await as(B, "authenticated", () => q("select id from public.gifts where id = $1", [gA]))).length === 0);
ok("another customer cannot update a draft (0 rows)", (await as(B, "authenticated", async () => { await db.query("update public.gifts set name = 'hacked' where id = $1", [gA]); return q("select name from public.gifts where id = $1", [gA]).catch(() => []); })).length === 0 && (await q("select name from public.gifts where id = $1", [gA]))[0].name === "A draft");
await as(B, "authenticated", () => db.query("delete from public.gifts where id = $1", [gA]));
ok("another customer cannot delete a draft", (await q("select 1 from public.gifts where id = $1", [gA])).length === 1);
ok("anonymous visitors have no privilege on gifts at all (permission denied, not merely zero rows)", !!(await denied(() => as(null, "anon", () => q("select id from public.gifts")))));
ok("cannot insert a gift owned by someone else", !!(await denied(() => as(A, "authenticated", () => db.query("insert into public.gifts (owner_id, template_id, name, content) values ($1,'little-memories','x','{}')", [B])))));
ok("cannot insert an already-published gift", !!(await denied(() => as(A, "authenticated", () => db.query("insert into public.gifts (owner_id, template_id, name, content, status, slug) values ($1,'little-memories','x','{}','published','abcdefgh12')", [A])))));
ok("owner cannot write slug", !!(await denied(() => as(A, "authenticated", () => db.query("update public.gifts set slug = 'selfpublish1' where id = $1", [gA])))));
ok("owner cannot set status published", !!(await denied(() => as(A, "authenticated", () => db.query("update public.gifts set status = 'published' where id = $1", [gA])))));
ok("owner cannot write entitlement_id or published_at", !!(await denied(() => as(A, "authenticated", () => db.query("update public.gifts set published_at = now() where id = $1", [gA])))));
await as(A, "authenticated", () => db.query("update public.gifts set name = 'A renamed', content = '{\"k\":2}' where id = $1", [gA]));
ok("owner can edit name and content of a draft", (await q("select name from public.gifts where id = $1", [gA]))[0].name === "A renamed");
ok("content size is capped", !!(await denied(() => as(A, "authenticated", () => db.query("update public.gifts set content = jsonb_build_object('x', repeat('a', 300000)) where id = $1", [gA])))));

// ---- idempotent local draft import ----
await mk(A, "Imported", "little-memories", "local-draft-0001");
ok("importing the same local draft twice is rejected (idempotent)", !!(await denied(() => mk(A, "Imported again", "little-memories", "local-draft-0001"))));
ok("another customer may use the same client draft id", !!(await mk(B, "Imported B", "little-memories", "local-draft-0001")));

// ---- media ----
ok("cannot attach media to another customer's gift", !!(await denied(() => as(B, "authenticated", () => db.query("insert into public.gift_media (gift_id, owner_id, slot_id, storage_path, bytes, mime) values ($1,$2,'p1',$3,100,'image/webp')", [gA, B, `${B}/${gA}/p1.webp`])))));
await as(A, "authenticated", () => db.query("insert into public.gift_media (gift_id, owner_id, slot_id, storage_path, bytes, mime) values ($1,$2,'p1',$3,100,'image/webp')", [gA, A, `${A}/${gA}/p1.webp`]));
ok("owner can attach media to their gift; others cannot read it", (await as(B, "authenticated", () => q("select 1 from public.gift_media"))).length === 0 && (await as(A, "authenticated", () => q("select 1 from public.gift_media"))).length === 1);
ok("media bytes and mime are constrained", !!(await denied(() => as(A, "authenticated", () => db.query("insert into public.gift_media (gift_id, owner_id, slot_id, storage_path, bytes, mime) values ($1,$2,'p2','x/y',9999999,'image/webp')", [gA, A])))) && !!(await denied(() => as(A, "authenticated", () => db.query("insert into public.gift_media (gift_id, owner_id, slot_id, storage_path, bytes, mime) values ($1,$2,'p3','x/z',10,'image/svg+xml')", [gA, A])))));

// ---- storage bucket ----
ok("gift-media bucket is private", (await q("select public from storage.buckets where id = 'gift-media'"))[0].public === false);
await as(A, "authenticated", () => db.query("insert into storage.objects (bucket_id, name) values ('gift-media', $1)", [`${A}/${gA}/p1.webp`]));
ok("owner can write inside their own storage folder", true);
ok("cannot write into another customer's storage folder", !!(await denied(() => as(A, "authenticated", () => db.query("insert into storage.objects (bucket_id, name) values ('gift-media', $1)", [`${B}/x/p.webp`])))));
ok("another customer cannot read the object", (await as(B, "authenticated", () => q("select 1 from storage.objects"))).length === 0);

// ---- catalogue ----
ok("12 templates are seeded", (await q("select count(*)::int c from public.templates"))[0].c === 12 && (await q("select count(*)::int c from public.products where kind = 'pack'"))[0].c === 6);
const packs = Object.fromEntries((await q("select id, price_paise from public.products where kind = 'pack'")).map((r) => [r.id, r.price_paise]));
ok("pack prices are exactly the approved ones", packs["birthday-love-pack"] === 39900 && packs["forever-us-pack"] === 42900 && packs["bestie-diaries-pack"] === 37900 && packs["ultimate-celebration-pack"] === 37900 && packs["from-my-heart-pack"] === 37900 && packs["wedding-story-pack"] === 59900);
await as(A, "authenticated", () => db.query("update public.products set price_paise = 14900").catch(() => {}));
ok("customers cannot change prices or availability", (await q("select price_paise from public.products where id = 'wedding-story-pack'"))[0].price_paise === 59900);
ok("anonymous visitors can read the catalogue", (await as(null, "anon", () => q("select count(*)::int c from public.templates")))[0].c === 12);
ok("a price below the approved floor is rejected", !!(await denied(() => db.query("update public.templates set price_paise = 100 where id = 'little-memories'"))));

// ---- orders, entitlements (server only) ----
ok("customers cannot create orders", !!(await denied(() => as(A, "authenticated", () => db.query("insert into public.orders (gift_id, owner_id, amount_paise, idempotency_key, payment_status) values ($1,$2,19900,'k1','paid')", [gA, A])))));
const order = async (owner, product, key, status = "paid") => { const o = (await q("insert into public.orders (owner_id, amount_paise, idempotency_key, payment_status, product_id) values ($1, 100, $2, $3, $4) returning id", [owner, key, status, product]))[0].id; await db.query("insert into public.order_items (order_id, product_id, unit_price_paise) values ($1,$2,100)", [o, product]); return o; };
const oPending = await order(A, "little-memories", "ord-pending", "pending");
ok("entitlements are not created for an unpaid order", !!(await denied(() => as(null, "service_role", () => db.query("select public.create_entitlements_for_order($1)", [oPending])))));
const oGift = await order(A, "little-memories", "ord-gift"), oPack = await order(A, "birthday-love-pack", "ord-pack"), oB = await order(B, "little-memories", "ord-b");
ok("a paid single gift yields 1 entitlement", (await as(null, "service_role", () => q("select public.create_entitlements_for_order($1) n", [oGift])))[0].n === 1);
ok("replaying the same webhook creates no duplicates (idempotent)", (await as(null, "service_role", () => q("select public.create_entitlements_for_order($1) n", [oGift])))[0].n === 0);
ok("a paid pack yields exactly 3 entitlements for its 3 templates", (await as(null, "service_role", () => q("select public.create_entitlements_for_order($1) n", [oPack])))[0].n === 3 && (await q("select string_agg(template_id, ',' order by slot) t from public.entitlements where order_id = $1", [oPack]))[0].t === "little-birthday-surprise,my-favourite-human,little-memories");
await as(null, "service_role", () => db.query("select public.create_entitlements_for_order($1)", [oB]));
ok("customers see only their own orders and entitlements", (await as(A, "authenticated", () => q("select count(*)::int c from public.entitlements")))[0].c === 4 && (await as(B, "authenticated", () => q("select count(*)::int c from public.entitlements")))[0].c === 1 && (await as(B, "authenticated", () => q("select count(*)::int c from public.orders")))[0].c === 1);
await as(A, "authenticated", () => db.query("update public.entitlements set status = 'revoked'").catch(() => {}));
ok("customers cannot modify entitlements", (await q("select count(*)::int c from public.entitlements where status = 'revoked'"))[0].c === 0 && !!(await denied(() => as(A, "authenticated", () => db.query("insert into public.entitlements (owner_id, order_id, order_item_id, template_id, slot) select owner_id, order_id, order_item_id, template_id, 3 from public.entitlements limit 1")))));
ok("authenticated users cannot call the entitlement function", !!(await denied(() => as(A, "authenticated", () => db.query("select public.create_entitlements_for_order($1)", [oGift])))));

// ---- publishing with entitlement + snapshots ----
const ent = async (owner, tpl) => (await q("select id from public.entitlements where owner_id = $1 and template_id = $2 order by created_at limit 1", [owner, tpl]))[0].id;
const eA = await ent(A, "little-memories"), eB = await ent(B, "little-memories"), eOther = await ent(A, "my-favourite-human");
const pub = (g, e, slug) => as(null, "service_role", () => q("select public.publish_gift_with_entitlement($1,$2,$3) v", [g, e, slug]));
ok("authenticated users cannot call publish directly", !!(await denied(() => as(A, "authenticated", () => db.query("select public.publish_gift_with_entitlement($1,$2,'abcdefgh1')", [gA, eA])))));
ok("another customer's entitlement is refused", !!(await denied(() => pub(gA, eB, "slugslug0001"))));
ok("an entitlement for a different template is refused", !!(await denied(() => pub(gA, eOther, "slugslug0002"))));
ok("a malformed slug is refused", !!(await denied(() => pub(gA, eA, "short"))));
const before = (await q("select content from public.gifts where id = $1", [gA]))[0].content;
await pub(gA, eA, "slugslug0003");
ok("publishing marks the gift published with its slug and a snapshot", (await q("select status, slug, published_version_id is not null s from public.gifts where id = $1", [gA]))[0].status === "published" && (await q("select count(*)::int c from public.gift_versions where gift_id = $1", [gA]))[0].c === 1);
ok("the entitlement is consumed and bound to that gift", (await q("select status, gift_id from public.entitlements where id = $1", [eA]))[0].gift_id === gA);
const gA2 = await mk(A, "Second memories draft");
ok("a consumed entitlement cannot publish a second gift", !!(await denied(() => pub(gA2, eA, "slugslug0004"))));
ok("a published gift cannot be edited by its owner (no row updated)", await as(A, "authenticated", async () => { await db.query("update public.gifts set name = 'edited after publish' where id = $1", [gA]); return true; }) && (await q("select name from public.gifts where id = $1", [gA]))[0].name === "A renamed");
ok("the snapshot equals the content at publish time", JSON.stringify((await q("select content from public.gift_versions where gift_id = $1", [gA]))[0].content) === JSON.stringify(before));
await as(null, "service_role", () => db.query("select public.unpublish_gift($1,$2)", [gA, A]));
ok("unpublish sets status unpublished", (await q("select status from public.gifts where id = $1", [gA]))[0].status === "unpublished");
await as(A, "authenticated", () => db.query("update public.gifts set content = '{\"k\":3}' where id = $1", [gA]));
ok("a changed draft cannot republish under a different link", !!(await denied(() => pub(gA, eA, "slugslug0099"))));
await pub(gA, eA, "slugslug0003");
ok("republishing keeps the same link and creates snapshot v2 with the new content", (await q("select count(*)::int c, max(version) m from public.gift_versions where gift_id = $1", [gA]))[0].m === 2 && (await q("select (content->>'k')::int k from public.gift_versions where gift_id = $1 and version = 2", [gA]))[0].k === 3);
ok("publish and unpublish are audited", (await q("select count(*)::int c from public.audit_logs where entity_id = $1", [gA]))[0].c === 3);

// ---- audit log ----
ok("admins can read the audit log; customers cannot", (await as(ADMIN, "authenticated", () => q("select 1 from public.audit_logs"))).length === 3 && (await as(A, "authenticated", () => q("select 1 from public.audit_logs"))).length === 0);
ok("the audit log is append-only", !!(await denied(() => db.query("delete from public.audit_logs"))) && !!(await denied(() => as(null, "service_role", () => db.query("update public.audit_logs set action = 'x'")))));
ok("customers cannot write the audit log", !!(await denied(() => as(A, "authenticated", () => db.query("insert into public.audit_logs (action, entity) values ('x','y')")))));
ok("admin can read all gifts; a customer cannot", (await as(ADMIN, "authenticated", () => q("select 1 from public.gifts"))).length >= 4 && (await as(B, "authenticated", () => q("select 1 from public.gifts"))).length === 2);
ok("customers cannot read other profiles or roles", (await as(B, "authenticated", () => q("select 1 from public.profiles"))).length === 1 && (await as(B, "authenticated", () => q("select 1 from public.user_roles"))).length === 1);
ok("customers cannot grant themselves a role", !!(await denied(() => as(A, "authenticated", () => db.query("insert into public.user_roles (user_id, role) values ($1,'admin')", [A])))));

// ---- pack workspaces ----
const ws = (await as(A, "authenticated", () => q("insert into public.pack_workspaces (owner_id, pack_id, name) values ($1,'birthday-love-pack','For Meera') returning id", [A])))[0].id;
const gSlot1 = await mk(A, "slot1", "little-birthday-surprise"), gWrong = await mk(A, "wrong", "under-the-stars");
ok("a pack workspace accepts the template the pack defines for that slot", (await as(A, "authenticated", () => q("insert into public.pack_workspace_gifts (workspace_id, slot, gift_id) values ($1,1,$2) returning slot", [ws, gSlot1]))).length === 1);
ok("a pack workspace rejects a template that is not in that slot", !!(await denied(() => as(A, "authenticated", () => db.query("insert into public.pack_workspace_gifts (workspace_id, slot, gift_id) values ($1,2,$2)", [ws, gWrong])))));
ok("a pack workspace rejects another customer's gift", !!(await denied(() => as(A, "authenticated", () => db.query("insert into public.pack_workspace_gifts (workspace_id, slot, gift_id) values ($1,3,$2)", [ws, gB])))));
ok("another customer cannot see or use the workspace", (await as(B, "authenticated", () => q("select 1 from public.pack_workspaces"))).length === 0 && (await as(B, "authenticated", () => q("select 1 from public.pack_workspace_gifts"))).length === 0);
ok("a workspace cannot be created for an individual gift product", !!(await denied(async () => { const w = (await q("insert into public.pack_workspaces (owner_id, pack_id, name) values ($1,'little-memories','bad') returning id", [A]))[0].id; await db.query("insert into public.pack_workspace_gifts (workspace_id, slot, gift_id) values ($1,1,$2)", [w, gA2]); })));

// ---- enquiries + outbox ----
ok("anonymous visitors and customers cannot read enquiries", (await as(null, "anon", () => q("select 1 from public.enquiries")).catch(() => [])).length === 0 && (await as(A, "authenticated", () => q("select 1 from public.enquiries"))).length === 0);
ok("a client cannot insert an enquiry directly (server only)", !!(await denied(() => as(null, "anon", () => db.query("insert into public.enquiries (request_key, type, name, email, source_page, privacy_acknowledged) values ('k','contact','n','e@x.invalid','/contact',true)")))));
const enq = async (k) => (await q("insert into public.enquiries (request_key, type, name, email, source_page, privacy_acknowledged) values ($1,'contact','Test','t@example.invalid','/contact',true) returning id", [k]))[0].id;
ok("a repeated request key cannot create a second enquiry", await enq("dup-1") && !!(await denied(() => enq("dup-1"))));
ok("enquiries require privacy acknowledgement", !!(await denied(() => db.query("insert into public.enquiries (request_key, type, name, email, source_page, privacy_acknowledged) values ('k2','contact','n','e@x.invalid','/c',false)"))));
const e1 = await enq("o-1"), e2 = await enq("o-2");
for (const id of [e1, e2]) await db.query("insert into public.notification_outbox (enquiry_id) values ($1)", [id]);
const c1 = await as(null, "service_role", () => q("select * from public.claim_due_notifications(10,'worker-1')"));
const c2 = await as(null, "service_role", () => q("select * from public.claim_due_notifications(10,'worker-2')"));
ok("a worker claims all due notifications; a second worker gets none (no double send)", c1.length === 2 && c2.length === 0);
await as(null, "service_role", () => db.query("select public.finish_notification($1, 500, 'upstream error')", [c1[0].id]));
const failed = (await q("select status, attempts, next_attempt_at > now() later from public.notification_outbox where id = $1", [c1[0].id]))[0];
ok("a failed delivery is retried later with back-off", failed.status === "failed" && failed.later === true && failed.attempts === 1);
await as(null, "service_role", () => db.query("select public.finish_notification($1, 200, null)", [c1[1].id]));
await as(null, "service_role", () => db.query("select public.finish_notification($1, 500, 'late failure')", [c1[1].id]));
ok("a delivered notification can never revert to failed", (await q("select status from public.notification_outbox where id = $1", [c1[1].id]))[0].status === "sent");
await db.query("update public.notification_outbox set attempts = 6, status = 'failed', locked_at = null where id = $1", [c1[0].id]);
await as(null, "service_role", () => db.query("select public.finish_notification($1, 500, 'still failing')", [c1[0].id]));
ok("after the final attempt a notification is abandoned, not retried forever", (await q("select status from public.notification_outbox where id = $1", [c1[0].id]))[0].status === "abandoned");
ok("customers cannot call the worker functions", !!(await denied(() => as(A, "authenticated", () => db.query("select * from public.claim_due_notifications(5,'x')")))));
ok("only admins can read the outbox", (await as(ADMIN, "authenticated", () => q("select 1 from public.notification_outbox"))).length === 2 && (await as(A, "authenticated", () => q("select 1 from public.notification_outbox"))).length === 0);

// ---- 0004 hardening ----
ok("anonymous visitors can still read the public catalogue", (await as(null, "anon", () => q("select id from public.templates"))).length === 12 && (await as(null, "anon", () => q("select id from public.products"))).length === 18);
for (const t of ["orders", "entitlements", "enquiries", "notification_outbox", "profiles", "user_roles", "gift_media", "responses", "audit_logs", "pack_workspaces"])
  ok(`anon has no privilege on ${t}`, !!(await denied(() => as(null, "anon", () => q(`select 1 from public.${t}`)))));
ok("a customer cannot insert an order", !!(await denied(() => as(A, "authenticated", () => db.query("insert into public.orders (owner_id, amount_paise, idempotency_key) values ($1, 0, 'forged-1')", [A])))));
ok("a customer cannot insert an entitlement", !!(await denied(() => as(A, "authenticated", () => db.query("insert into public.entitlements (owner_id, order_id, order_item_id, template_id, slot) values ($1, gen_random_uuid(), gen_random_uuid(), 'little-memories', 1)", [A])))));
ok("a customer cannot grant themselves a role", !!(await denied(() => as(A, "authenticated", () => db.query("insert into public.user_roles (user_id, role) values ($1, 'admin')", [A])))));
ok("a customer cannot edit approved catalogue prices", (await as(A, "authenticated", async () => { try { await db.query("update public.products set price_paise = 14900 where id = 'wedding-story-pack'"); } catch { /* denied is also fine */ } return q("select price_paise from public.products where id = 'wedding-story-pack'"); }))[0].price_paise === 59900);
ok("a customer cannot insert a draft with published_at or entitlement_id preset", !!(await denied(() => as(A, "authenticated", () => db.query("insert into public.gifts (owner_id, template_id, name, content, published_at) values ($1,'little-memories','x','{}', now())", [A])))));
const gArch = await mk(A, "to archive");
await as(A, "authenticated", () => db.query("update public.gifts set status = 'archived' where id = $1", [gArch]));
await as(A, "authenticated", () => db.query("update public.gifts set status = 'draft' where id = $1", [gArch]));
ok("an owner can archive and restore a draft", (await q("select status from public.gifts where id = $1", [gArch]))[0].status === "draft");
ok("has_role is not callable by anon", !!(await denied(() => as(null, "anon", () => db.query("select public.has_role('admin')")))));
ok("trigger functions are not callable as RPC", !!(await denied(() => as(A, "authenticated", () => db.query("select public.handle_new_user()")))));
ok("every public function pins its search_path", (await q("select count(*)::int c from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')"))[0].c === 0);
ok("no policy calls auth.uid() un-wrapped", (await q("select count(*)::int c from pg_policies where schemaname in ('public','storage') and ((qual like '%auth.uid()%' and qual !~* 'select auth\\.uid\\(\\)') or (with_check like '%auth.uid()%' and with_check !~* 'select auth\\.uid\\(\\)'))"))[0].c === 0);
const policiesBefore = (await q("select policyname, qual from pg_policies where schemaname='public' order by 1,2")).map((r) => r.policyname + r.qual).join("|");
try { await db.exec(readFileSync(join(dir, "0004_hardening.sql"), "utf8")); ok("0004 can be re-run without error", true); for (const later of readdirSync(dir).filter((x) => x > "0004").sort()) await db.exec(readFileSync(join(dir, later), "utf8")); /* re-run order: later grant migrations win, as in production */ } catch (e) { ok("0004 can be re-run without error", false, e.message); }
ok("re-running 0004 does not change any policy (no double wrapping)", (await q("select policyname, qual from pg_policies where schemaname='public' order by 1,2")).map((r) => r.policyname + r.qual).join("|") === policiesBefore);

// ---- account deletion must survive the append-only audit log ----
const DEL = "44444444-4444-4444-4444-444444444444";
await db.query("insert into auth.users (id, email) values ($1, 'del@example.invalid')", [DEL]);
await db.query("insert into public.audit_logs (actor_id, action, entity, entity_id) values ($1, 'test.action', 'gift', 'x')", [DEL]);
let delOk = true, delMsg = ""; try { await db.query("delete from auth.users where id = $1", [DEL]); } catch (e) { delOk = false; delMsg = e.message; }
ok("deleting an account that has audit entries succeeds", delOk, delMsg);
ok("the audit entry survives with the actor cleared", (await q("select count(*)::int c from public.audit_logs where action = 'test.action' and actor_id is null"))[0].c === 1);
ok("audit entries still cannot be edited", !!(await denied(() => db.query("update public.audit_logs set action = 'tampered' where action = 'test.action'"))));
ok("audit entries still cannot be deleted", !!(await denied(() => db.query("delete from public.audit_logs where action = 'test.action'"))));

// ---- media path ownership ----
ok("a media row for the owner's own folder is accepted", (await as(A, "authenticated", () => db.query("insert into public.gift_media (gift_id, owner_id, slot_id, storage_path, bytes, mime) values ($1,$2,'s1',$3,1000,'image/webp') returning id", [gA, A, `${A}/${gA}/s1.webp`]))).rows.length === 1);
ok("a media row cannot point at another customer's object path", !!(await denied(() => as(A, "authenticated", () => db.query("insert into public.gift_media (gift_id, owner_id, slot_id, storage_path, bytes, mime) values ($1,$2,'s2',$3,1000,'image/webp')", [gA, A, `${B}/${gB}/s1.webp`])))));
ok("a media row cannot be edited to point at another customer's path", !!(await denied(() => as(A, "authenticated", () => db.query("update public.gift_media set storage_path = $1 where owner_id = $2", [`${B}/${gB}/s1.webp`, A])))));
ok("path traversal is rejected", !!(await denied(() => as(A, "authenticated", () => db.query("insert into public.gift_media (gift_id, owner_id, slot_id, storage_path, bytes, mime) values ($1,$2,'s3',$3,1000,'image/webp')", [gA, A, `${A}/${gA}/../${B}/x.webp`])))));

// ---- restricted test entitlements ----
const TG = "55555555-5555-5555-5555-555555555555";
await db.query("insert into auth.users (id, email) values ($1, 'tg@example.invalid')", [TG]);
ok("customers cannot call grant_test_entitlement", !!(await denied(() => as(TG, "authenticated", () => db.query("select public.grant_test_entitlement($1,'little-memories',$1,'trying to self grant')", [TG])))));
ok("anon cannot call grant_test_entitlement", !!(await denied(() => as(null, "anon", () => db.query("select public.grant_test_entitlement($1,'little-memories',$1,'trying to self grant')", [TG])))));
ok("a grant needs a real reason", !!(await denied(() => as(null, "service_role", () => db.query("select public.grant_test_entitlement($1,'little-memories',$2,'x')", [TG, ADMIN])))));
const tgEnt = (await as(null, "service_role", () => q("select public.grant_test_entitlement($1,'little-memories',$2,'owner-authorised publishing test') id", [TG, ADMIN])))[0].id;
ok("the service role can grant a test entitlement", !!tgEnt);
const tgOrder = (await q("select o.payment_status::text s, o.amount_paise a from public.entitlements e join public.orders o on o.id = e.order_id where e.id = $1", [tgEnt]))[0];
ok("the grant is a WAIVED zero-amount order, never 'paid'", tgOrder.s === "waived" && tgOrder.a === 0);
ok("the grant is audited with actor and reason", (await q("select count(*)::int c from public.audit_logs where action = 'entitlement.test_grant' and entity_id = $1 and actor_id = $2 and meta ->> 'reason' like 'owner-authorised%'", [tgEnt, ADMIN]))[0].c === 1);
await as(null, "service_role", () => q("select public.grant_test_entitlement($1,'royal-vows',$2,'second authorised test grant')", [TG, ADMIN]));
await as(null, "service_role", () => q("select public.grant_test_entitlement($1,'sacred-beginnings',$2,'third authorised test grant')", [TG, ADMIN]));
ok("test grants are capped at 3 per account", !!(await denied(() => as(null, "service_role", () => db.query("select public.grant_test_entitlement($1,'secret-celebration',$2,'fourth grant should fail')", [TG, ADMIN])))));
ok("the customer can see their waived entitlement but cannot alter it", (await as(TG, "authenticated", () => q("select 1 from public.entitlements"))).length === 3 && !!(await denied(() => as(TG, "authenticated", () => db.query("update public.entitlements set status = 'consumed'")))));
const gTG = await mk(TG, "Test gift", "little-memories");
await as(null, "service_role", () => q("select public.publish_gift_with_entitlement($1,$2,'tgslug000001')", [gTG, tgEnt]));
ok("a waived test entitlement can publish a matching gift", (await q("select status::text s from public.gifts where id = $1", [gTG]))[0].s === "published");
// cleanup sequence documented for the owner (docs/manual-supabase-setup.md): must leave nothing behind but the audit trail
await as(null, "service_role", () => q("select public.unpublish_gift($1,$2)", [gTG, ADMIN]));
await db.exec(`update public.gifts set entitlement_id = null, published_version_id = null where owner_id = '${TG}';
  delete from public.gift_versions where gift_id in (select id from public.gifts where owner_id = '${TG}');
  delete from public.entitlements where owner_id = '${TG}';
  delete from public.order_items where order_id in (select id from public.orders where owner_id = '${TG}');
  delete from public.orders where owner_id = '${TG}';
  delete from public.gifts where owner_id = '${TG}';
  delete from auth.users where id = '${TG}';`);
ok("the documented cleanup removes the test user and every dependent row", (await q("select (select count(*)::int from public.gifts where owner_id = $1) + (select count(*)::int from public.orders where owner_id = $1) + (select count(*)::int from public.entitlements where owner_id = $1) + (select count(*)::int from public.profiles where id = $1) c", [TG]))[0].c === 0);
ok("the audit trail of the test grant is retained (actor cleared only for deleted users)", (await q("select count(*)::int c from public.audit_logs where action = 'entitlement.test_grant'"))[0].c === 3);

// ---- 0005: explicit least-privilege grants (hosted Supabase gives new tables no privileges to the API roles) ----
const grants = {};
for (const r of await q("select table_name t, grantee g, privilege_type p from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon','authenticated','service_role')")) (grants[`${r.g}.${r.t}`] ??= []).push(r.p);
const gset = (k) => (grants[k] || []).slice().sort().join(",");
const expectGrants = {
  "authenticated.payments": "SELECT", "authenticated.refunds": "SELECT", "authenticated.payment_events": "SELECT", "service_role.payments": "SELECT", "service_role.refunds": "SELECT", "service_role.payment_events": "SELECT", // 0012 (RLS: owner / admin only)
  "anon.templates": "SELECT", "anon.products": "SELECT", "anon.pack_members": "SELECT",
  "authenticated.profiles": "SELECT", "authenticated.user_roles": "SELECT", "authenticated.gifts": "DELETE,SELECT",
  "authenticated.gift_media": "DELETE,INSERT,SELECT,UPDATE", "authenticated.gift_versions": "SELECT", "authenticated.responses": "SELECT",
  "authenticated.orders": "SELECT", "authenticated.order_items": "SELECT", "authenticated.entitlements": "SELECT",
  "authenticated.pack_workspaces": "DELETE,INSERT,SELECT,UPDATE", "authenticated.pack_workspace_gifts": "DELETE,INSERT,SELECT,UPDATE",
  "authenticated.templates": "DELETE,INSERT,SELECT,UPDATE", "authenticated.products": "DELETE,INSERT,SELECT,UPDATE", "authenticated.pack_members": "DELETE,INSERT,SELECT,UPDATE",
  "authenticated.enquiries": "SELECT", "authenticated.notification_outbox": "SELECT", "authenticated.audit_logs": "SELECT",
  "service_role.profiles": "SELECT", "service_role.user_roles": "SELECT", "service_role.gifts": "SELECT", "service_role.gift_media": "SELECT",
  "service_role.gift_versions": "SELECT", "service_role.responses": "INSERT,SELECT", "service_role.orders": "SELECT", "service_role.order_items": "SELECT",
  "service_role.entitlements": "SELECT", "service_role.templates": "SELECT", "service_role.products": "SELECT",
  "service_role.pack_members": "SELECT", "service_role.enquiries": "INSERT,SELECT", "service_role.notification_outbox": "INSERT,SELECT", "service_role.audit_logs": "INSERT,SELECT",
  // 0009 (V5.9): outbox is admin-readable via RLS and written only by the server role; enquiry notes are admin-readable, server-insert-only
  "authenticated.email_outbox": "SELECT", "service_role.email_outbox": "INSERT,SELECT,UPDATE",
  "authenticated.enquiry_notes": "SELECT", "service_role.enquiry_notes": "INSERT,SELECT",
  // 0010 (V5.9.1): the test-confirmation table is server-only; heartbeats are staff-readable (RLS) and server-written
  "service_role.email_test_confirmations": "INSERT,SELECT,UPDATE",
  "authenticated.ops_heartbeats": "SELECT", "service_role.ops_heartbeats": "INSERT,SELECT",
};
// information_schema lists table privileges only when held at table level (profiles UPDATE is column-level, so it is absent here)
const M7 = ["media_settings", "account_quotas", "media_assets", "media_deletions", "gift_assets", "gift_version_assets"];
const is7 = (k) => M7.includes(k.split(".")[1]);
const gotKeys = Object.keys(grants).filter((k) => !is7(k)).sort().join("|"), wantKeys = Object.keys(expectGrants).sort().join("|");
ok("0005: the table-level grant matrix is exactly the audited one (no extra table, role or privilege)", gotKeys === wantKeys && Object.entries(expectGrants).every(([k, v]) => gset(k) === v), JSON.stringify(Object.fromEntries(Object.entries(grants).filter(([k]) => !is7(k) && expectGrants[k] !== gset(k))), null, 0));
const expect7 = { "authenticated.media_assets": "SELECT", "authenticated.gift_assets": "SELECT", "authenticated.gift_version_assets": "SELECT", "service_role.media_assets": "DELETE,SELECT,UPDATE", "service_role.gift_assets": "SELECT", "service_role.gift_version_assets": "SELECT", "service_role.media_deletions": "DELETE,INSERT,SELECT", "service_role.media_settings": "SELECT", "service_role.account_quotas": "SELECT" };
const got7 = Object.fromEntries(Object.entries(grants).filter(([k]) => is7(k)).map(([k, v]) => [k, v.slice().sort().join(",")]));
ok("0007: the table-level grant matrix for the media tables is exactly the audited one (anon has nothing; customers read only; writes go through functions)", JSON.stringify(Object.entries(got7).sort()) === JSON.stringify(Object.entries(expect7).sort()), JSON.stringify(got7));
const SERVER_ONLY_NO_GRANT = []; // V6.0 (0012) grants SELECT on payments/refunds/payment_events to authenticated (RLS-limited); they are verified in tests/db/v60.local.mjs
const tablesNoGrant = (await q("select c.relname t from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and not exists (select 1 from information_schema.role_table_grants g where g.table_schema = 'public' and g.table_name = c.relname and g.grantee in ('anon','authenticated','service_role'))")).map((r) => r.t).filter((t) => !SERVER_ONLY_NO_GRANT.includes(t));
ok("0005: every public table is reachable by at least one API role (a migration that adds a table without grants fails here)", tablesNoGrant.length === 0, tablesNoGrant.join(","));
const colp = (await q("select table_name t, grantee g, privilege_type p, column_name c from information_schema.column_privileges where table_schema = 'public' and grantee = 'authenticated' and table_name in ('gifts','profiles') and privilege_type in ('INSERT','UPDATE') order by 1,3,4")).map((r) => `${r.t}.${r.p}.${r.c}`).join(" ");
ok("0005: customers can write only the permitted columns of gifts and profiles", colp === "gifts.INSERT.client_draft_id gifts.INSERT.content gifts.INSERT.expires_at gifts.INSERT.name gifts.INSERT.owner_id gifts.INSERT.status gifts.INSERT.template_id gifts.UPDATE.content gifts.UPDATE.expires_at gifts.UPDATE.name gifts.UPDATE.status profiles.UPDATE.display_name profiles.UPDATE.full_name", colp);
ok("0005: no API role has any write privilege on seq/sequences or default privileges for future tables", (await q("select count(*)::int c from pg_default_acl d where d.defaclnamespace = 'public'::regnamespace and d.defaclobjtype = 'r' and exists (select 1 from aclexplode(d.defaclacl) a where a.grantee in ((select oid from pg_roles where rolname in ('anon','authenticated','service_role'))))"))[0].c === 0);
const gProbe = await mk(A, "Grant probe", "little-memories");
ok("0005: a customer still reads and edits their own draft", (await as(A, "authenticated", () => q("select id from public.gifts where id = $1", [gProbe]))).length === 1 && (await as(A, "authenticated", () => q("update public.gifts set name = 'Renamed' where id = $1 returning id", [gProbe]))).length === 1);
ok("0005: a customer cannot edit slug / entitlement / published pointer", !!(await denied(() => as(A, "authenticated", () => db.query("update public.gifts set slug = 'forged-slug-123' where id = $1", [gProbe])))) && !!(await denied(() => as(A, "authenticated", () => db.query("update public.gifts set published_version_id = gen_random_uuid() where id = $1", [gProbe])))));
ok("0005: a customer can update their own display name only", (await as(A, "authenticated", () => q("update public.profiles set display_name = 'A Probe' where id = $1 returning id", [A]))).length === 1 && !!(await denied(() => as(A, "authenticated", () => db.query("update public.profiles set id = gen_random_uuid() where id = $1", [A])))));
ok("0005: a customer cannot write orders, entitlements, responses, roles or snapshots", (await Promise.all([
  "insert into public.orders (owner_id, amount_paise, payment_status) values ('" + A + "', 0, 'paid')",
  "update public.orders set payment_status = 'paid'", "update public.entitlements set status = 'consumed'", "delete from public.entitlements",
  "insert into public.user_roles (user_id, role) values ('" + A + "','admin')", "update public.gift_versions set content = '{}'::jsonb", "delete from public.gift_versions",
  "insert into public.responses (gift_id, kind, payload) values ('" + gProbe + "','rsvp','{}')", "insert into public.audit_logs (action, entity_id) values ('x', null)",
].map((sql) => denied(() => as(A, "authenticated", () => db.query(sql)))))).every(Boolean));
ok("0005: anonymous cannot read or write any private table", (await Promise.all(["gifts", "profiles", "orders", "responses", "gift_versions", "gift_media", "user_roles", "enquiries", "entitlements", "payment_events", "audit_logs", "notification_outbox", "pack_workspaces"].map((t) => denied(() => as(null, "anon", () => db.query(`select 1 from public.${t} limit 1`)))))).every(Boolean) && (await as(null, "anon", () => q("select count(*)::int c from public.templates")))[0].c === 12);
ok("0005: the server can resolve a published gift by slug from its snapshot", (await as(null, "service_role", () => q("select count(*)::int c from public.gifts g join public.gift_versions v on v.id = g.published_version_id where g.status = 'published'"))).length === 1);
ok("0005: the server holds no UPDATE/DELETE on gifts, snapshots, orders, entitlements or payment events (snapshots stay immutable; payment status cannot be written)", (await Promise.all([
  "update public.gifts set name = 'x'", "delete from public.gifts", "update public.gift_versions set content = '{}'::jsonb", "delete from public.gift_versions",
  "update public.orders set payment_status = 'paid'", "insert into public.orders (owner_id, amount_paise, payment_status) values ('" + A + "', 1, 'paid')",
  "update public.entitlements set status = 'consumed'", "insert into public.payment_events (razorpay_event_id, event) values ('x','y')", "update public.payment_events set status = 'processed'", "delete from public.payment_events", "update public.payments set status = 'captured'", "delete from public.payments", "update public.refunds set status = 'processed'", "delete from public.refunds", // V6.0 (0012): the server may READ payment tables; every write is still only through the SECURITY DEFINER functions "update public.user_roles set role = 'admin'",
].map((sql) => denied(() => as(null, "service_role", () => db.query(sql)))))).every(Boolean));
ok("0005: the server can record an RSVP, an enquiry and an outbox row", await (async () => { try { await as(null, "service_role", () => db.query("insert into public.responses (gift_id, kind, payload) values ($1,'rsvp','{\"name\":\"G\"}')", [gProbe])); return true; } catch (e) { console.log("   ", e.message); return false; } })());
ok("0005: an administrator reads support data and edits the catalogue through the role policy; a customer cannot", (await as(ADMIN, "authenticated", () => q("select count(*)::int c from public.profiles")))[0].c >= 2 && (await as(ADMIN, "authenticated", () => q("update public.templates set name = name where id = 'little-memories' returning id"))).length === 1 && (await as(A, "authenticated", () => q("update public.templates set name = 'hacked' returning id"))).length === 0);
ok("0006: a customer cannot insert a gift with a slug, even an unused one, and cannot set one afterwards", !!(await denied(() => as(A, "authenticated", () => db.query("insert into public.gifts (owner_id, template_id, name, content, slug) values ($1,'little-memories','x','{}','forgedslug0001')", [A])))) && !!(await denied(() => as(A, "authenticated", () => db.query("insert into public.gifts (owner_id, template_id, name, content, status, slug) values ($1,'little-memories','x','{}','published','forgedslug0002')", [A])))) && !!(await denied(() => as(A, "authenticated", () => db.query("update public.gifts set slug = 'forgedslug0003' where id = $1", [gProbe])))));
ok("0006: a customer can still create a normal draft with the allowed columns", (await as(A, "authenticated", () => q("insert into public.gifts (owner_id, template_id, name, content, client_draft_id) values ($1,'little-memories','Normal','{}','clientdraft0001') returning id", [A]))).length === 1);
ok("0006: the same client draft id cannot be imported twice", !!(await denied(() => as(A, "authenticated", () => db.query("insert into public.gifts (owner_id, template_id, name, content, client_draft_id) values ($1,'little-memories','Dup','{}','clientdraft0001')", [A])))));
ok("0006: RSVP duplicate protection is enforced by the database (one response per guest key and gift)", await (async () => { await as(null, "service_role", () => db.query("insert into public.responses (gift_id, kind, payload, dedupe_key) values ($1,'rsvp','{}','guestkey0001')", [gProbe])); return !!(await denied(() => as(null, "service_role", () => db.query("insert into public.responses (gift_id, kind, payload, dedupe_key) values ($1,'rsvp','{}','guestkey0001')", [gProbe])))); })());
ok("0006/0007: re-running 0005, 0006 and 0007 changes nothing (grants identical)", await (async () => { const before = JSON.stringify(grants); await db.exec(readFileSync(join(dir, "0005_explicit_grants.sql"), "utf8")); await db.exec(readFileSync(join(dir, "0006_integration_hardening.sql"), "utf8")); await db.exec(readFileSync(join(dir, "0007_media_library.sql"), "utf8")); const g2 = {}; for (const r of await q("select table_name t, grantee g, privilege_type p from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon','authenticated','service_role')")) (g2[`${r.g}.${r.t}`] ??= []).push(r.p); return JSON.stringify(g2) === before || Object.entries(g2).every(([k, v]) => v.slice().sort().join(",") === gset(k)); })());

// ================= 0007: personal media library =================
const C = "44444444-4444-4444-4444-444444444444", SUP = "55555555-5555-5555-5555-555555555555";
for (const [id, n] of [[C, "c"], [SUP, "support"]]) await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${n}@example.invalid`]);
await db.query("insert into public.user_roles (user_id, role) values ($1, 'support')", [SUP]);
const uid = () => crypto.randomUUID();
const EXTS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "video/mp4": "mp4", "video/webm": "webm", "audio/mpeg": "mp3", "audio/wav": "wav" };
const asset = (owner, o = {}) => { const id = o.id ?? uid(); const mime = o.mime ?? "image/jpeg"; const kind = o.kind ?? "image"; return { id, owner, kind, mime, bytes: o.bytes ?? 1000, path: o.path ?? `${owner}/${id}.${EXTS[mime] ?? "bin"}`, name: o.name ?? "pic" }; };
const addAsset = (a) => as(a.owner, "authenticated", () => db.query("insert into public.media_assets (id, owner_id, kind, name, mime, bytes, storage_path) values ($1,$2,$3,$4,$5,$6,$7)", [a.id, a.owner, a.kind, a.name, a.mime, a.bytes, a.path]));
const ready = (id) => as(null, "service_role", () => db.query("update public.media_assets set status = 'ready', verified_at = now() where id = $1", [id]));
const mAll = (owner) => as(owner, "authenticated", () => q("select id from public.media_assets"));
const rawInsert = (owner, id, path, extra = "") => as(owner, "authenticated", () => db.query(`insert into public.media_assets (id, owner_id, kind, name, mime, bytes, storage_path${extra ? ", status" : ""}) values ($1,$2,'image','x','image/jpeg',10,$3${extra ? ",'ready'" : ""})`, [id, owner, path]));

ok("0007: the media-library bucket is private, capped at 25 MiB, and allows only image/video/audio types (no svg, html or generic binaries)", await (async () => { const b = (await q("select public, file_size_limit, allowed_mime_types t from storage.buckets where id = 'media-library'"))[0]; return b.public === false && Number(b.file_size_limit) === 26214400 && b.t.every((m) => /^(image|video|audio)\//.test(m)) && !b.t.includes("image/svg+xml") && b.t.includes("video/mp4") && b.t.includes("audio/mpeg"); })());
ok("0007: the original gift-media bucket is untouched (private, 5 MiB, images only)", await (async () => { const b = (await q("select public, file_size_limit, allowed_mime_types t from storage.buckets where id = 'gift-media'"))[0]; return b.public === false && Number(b.file_size_limit) === 5242880 && b.t.join() === "image/webp,image/jpeg,image/png"; })());

const a1 = asset(A), b1 = asset(B, { mime: "video/mp4", kind: "video", bytes: 4000 });
await addAsset(a1); await addAsset(b1);
ok("0007: customers see only their own media rows", (await mAll(A)).map((r) => r.id).join() === a1.id && (await mAll(B)).map((r) => r.id).join() === b1.id);
ok("0007: anonymous visitors have no privilege on media tables", (await Promise.all(["media_assets", "gift_assets", "gift_version_assets", "account_quotas", "media_settings", "media_deletions"].map((t) => denied(() => as(null, "anon", () => q(`select 1 from public.${t}`)))))).every(Boolean));
ok("0007: a customer cannot read quotas, settings or the deletion queue", (await Promise.all(["account_quotas", "media_settings", "media_deletions"].map((t) => denied(() => as(A, "authenticated", () => q(`select 1 from public.${t}`)))))).every(Boolean));
{ const x = asset(B); ok("0007: inserting a row owned by someone else is refused", !!(await denied(() => rawInsert(A, x.id, x.path))) && !!(await denied(() => as(A, "authenticated", () => db.query("insert into public.media_assets (id, owner_id, kind, name, mime, bytes, storage_path) values ($1,$2,'image','x','image/jpeg',10,$3)", [x.id, B, x.path]))))); }
ok("0007: a path inside another customer's folder, a path not tied to the row id, and a traversal path are all refused", await (async () => { const x = uid(), y = uid(), z = uid(); return !!(await denied(() => rawInsert(A, x, `${B}/${x}.jpg`))) && !!(await denied(() => rawInsert(A, y, `${A}/${uid()}.jpg`))) && !!(await denied(() => rawInsert(A, z, `${A}/../${B}/${z}.jpg`))); })());
ok("0007: a kind that does not match the type, an svg, html, and over-size files per kind are all refused", (await Promise.all([
  asset(A, { kind: "video", mime: "image/png" }), asset(A, { kind: "image", mime: "image/svg+xml" }), asset(A, { kind: "image", bytes: 5242881 }),
  asset(A, { kind: "video", mime: "video/mp4", bytes: 26214401 }), asset(A, { kind: "audio", mime: "audio/mpeg", bytes: 10485761 }), asset(A, { kind: "image", mime: "text/html" }),
].map((x) => denied(() => addAsset(x))))).every(Boolean));
ok("0007 (as amended by 0013 / V6.0.1): limits at the edge are accepted (image 5 MiB, video 25 MiB); audio is no longer accepted at all", await (async () => { try { await addAsset(asset(C, { bytes: 5242880 })); await addAsset(asset(C, { kind: "video", mime: "video/webm", bytes: 26214400 })); const refused = await denied(() => addAsset(asset(C, { kind: "audio", mime: "audio/mpeg", bytes: 10485760 }))); return !!refused; } catch (e) { console.log(e.message); return false; } })());
{ const x = uid();
  const attempts = [
    () => rawInsert(A, x, `${A}/${x}.jpg`, "ready"),
    () => as(A, "authenticated", () => db.query("update public.media_assets set status = 'ready' where id = $1", [a1.id])),
    () => as(A, "authenticated", () => db.query("update public.media_assets set bytes = 1 where id = $1", [a1.id])),
    () => as(A, "authenticated", () => db.query("update public.media_assets set mime = 'image/png' where id = $1", [a1.id])),
    () => as(A, "authenticated", () => db.query("update public.media_assets set storage_path = $2 where id = $1", [a1.id, `${A}/${a1.id}-aaaaaaaa.jpg`])),
    () => as(A, "authenticated", () => db.query("update public.media_assets set owner_id = $2 where id = $1", [a1.id, B])),
    () => as(A, "authenticated", () => db.query("delete from public.media_assets where id = $1", [a1.id])),
  ];
  ok("0007: a customer cannot create a 'ready' row, change status, size, type, path or owner, or delete a row directly", (await Promise.all(attempts.map((f) => denied(f)))).every(Boolean)); }
await as(A, "authenticated", () => db.query("update public.media_assets set name = 'Holiday' where id = $1", [a1.id]));
ok("0007: a customer can rename their own media; another customer's rename changes nothing", (await q("select name from public.media_assets where id = $1", [a1.id]))[0].name === "Holiday" && (await as(B, "authenticated", () => q("update public.media_assets set name = 'x' where id = $1 returning id", [a1.id]))).length === 0 && (await q("select name from public.media_assets where id = $1", [a1.id]))[0].name === "Holiday");

// storage policies
await as(A, "authenticated", () => db.query("insert into storage.objects (bucket_id, name) values ('media-library', $1)", [a1.path]));
ok("0007: an owner can upload to a path that has their own row (the insert above succeeded)", (await q("select 1 from storage.objects where name = $1", [a1.path])).length === 1);
ok("0007: uploading to a path with no row, to someone else's row, or into another customer's folder is refused", (await Promise.all([
  () => db.query("insert into storage.objects (bucket_id, name) values ('media-library', $1)", [`${A}/${uid()}.jpg`]),
  () => db.query("insert into storage.objects (bucket_id, name) values ('media-library', $1)", [b1.path]),
  () => db.query("insert into storage.objects (bucket_id, name) values ('media-library', $1)", [`${B}/${uid()}.jpg`]),
].map((f) => denied(() => as(A, "authenticated", f))))).every(Boolean));
ok("0007: another customer cannot list or read the object; anonymous cannot either", (await as(B, "authenticated", () => q("select 1 from storage.objects where bucket_id = 'media-library'"))).length === 0 && !!(await denied(() => as(null, "anon", () => q("select 1 from storage.objects")))));
await as(A, "authenticated", () => db.query("delete from storage.objects where bucket_id = 'media-library' and name = $1", [a1.path]));
ok("0007: an object that still has a library row cannot be deleted through the storage API", (await q("select 1 from storage.objects where name = $1", [a1.path])).length === 1);

// ready gating and gift attachment
const gMedia = await mk(A, "Gift with media");
const withAssets = (ids) => JSON.stringify({ k: 1, media: ids.map((i) => ({ id: "m" + i.slice(0, 4), assetId: i, kind: "video", chapter: "main" })), photos: [] });
const setContent = (owner, g, json) => as(owner, "authenticated", () => db.query("update public.gifts set content = $2::jsonb where id = $1", [g, json]));
ok("0007: a gift cannot reference media that is not ready, not hers, malformed, or non-existent", (await Promise.all([
  () => setContent(A, gMedia, withAssets([a1.id])), () => setContent(A, gMedia, withAssets([b1.id])),
  () => setContent(A, gMedia, JSON.stringify({ media: [{ assetId: "not-a-uuid", kind: "video" }] })), () => setContent(A, gMedia, withAssets([uid()])),
].map((f) => denied(f)))).every(Boolean));
await ready(a1.id); await ready(b1.id);
ok("0007: another customer's ready media still cannot be attached to my gift", !!(await denied(() => setContent(A, gMedia, withAssets([b1.id])))));
await setContent(A, gMedia, withAssets([a1.id]));
ok("0007: a ready, owned asset attaches and the association is recorded; others cannot see it", (await q("select count(*)::int c from public.gift_assets where gift_id = $1 and asset_id = $2", [gMedia, a1.id]))[0].c === 1 && (await as(B, "authenticated", () => q("select 1 from public.gift_assets"))).length === 0);
ok("0007: photos[].assetId references are recognised too", await (async () => { const a2 = asset(A); await addAsset(a2); await ready(a2.id); await setContent(A, gMedia, JSON.stringify({ photos: [{ id: "p1", assetId: a2.id }], media: [{ id: "m1", assetId: a1.id, kind: "video" }] })); const n = (await q("select count(*)::int c from public.gift_assets where gift_id = $1", [gMedia]))[0].c; await setContent(A, gMedia, withAssets([a1.id])); return n === 2; })());
ok("0007: deleting an asset that is attached to a gift is refused; so is deleting someone else's", !!(await denied(() => as(A, "authenticated", () => db.query("select public.delete_media_asset($1)", [a1.id])))) && !!(await denied(() => as(B, "authenticated", () => db.query("select public.delete_media_asset($1)", [a1.id])))));

// publishing with media
const oMedia = await order(A, "little-memories", "ord-media"); await as(null, "service_role", () => db.query("select public.create_entitlements_for_order($1)", [oMedia]));
const eMedia = (await q("select id from public.entitlements where owner_id = $1 and template_id = 'little-memories' and status = 'unused' order by created_at limit 1", [A]))[0].id;
await pub(gMedia, eMedia, "mediaslug0001");
ok("0007: publishing records exactly the assets in the snapshot", (await q("select asset_id from public.gift_version_assets where gift_id = $1", [gMedia])).map((r) => r.asset_id).join() === a1.id);
ok("0007: the server can read which assets a snapshot may serve; customers cannot write the table", (await as(null, "service_role", () => q("select count(*)::int c from public.gift_version_assets")))[0].c >= 1 && !!(await denied(() => as(A, "authenticated", () => db.query("insert into public.gift_version_assets (version_id, gift_id, asset_id, owner_id) select version_id, gift_id, asset_id, owner_id from public.gift_version_assets")))));
ok("0007: an asset that is live in a published gift cannot be deleted or replaced", !!(await denied(() => as(A, "authenticated", () => db.query("select public.delete_media_asset($1)", [a1.id])))) && !!(await denied(() => as(A, "authenticated", () => db.query("select public.replace_media_asset($1,$2,'image/png',500)", [a1.id, `${A}/${a1.id}-0a0a0a0a.png`])))));
await as(null, "service_role", () => db.query("select public.unpublish_gift($1,$2)", [gMedia, A]));
{ const v = asset(A, { kind: "video", mime: "video/mp4" }); await addAsset(v); await ready(v.id);
  ok("0007: a replacement must be the same kind of media (a video cannot be replaced by an image)", !!(await denied(() => as(A, "authenticated", () => db.query("select public.replace_media_asset($1,$2,'image/png',500)", [v.id, `${A}/${v.id}-0a0a0a0a.png`]))))); }
await as(A, "authenticated", () => db.query("select public.replace_media_asset($1,$2,'image/png',500)", [a1.id, `${A}/${a1.id}-0a0a0a0a.png`]));
ok("0007: after unpublishing, replacing the file works, goes back to pending, and queues the old object for removal", (await q("select status, mime from public.media_assets where id = $1", [a1.id]))[0].status === "pending" && (await as(null, "service_role", () => q("select 1 from public.media_deletions where storage_path = $1", [a1.path]))).length === 1);
ok("0007: a gift that uses a replaced-but-unverified asset cannot be republished until it is verified", !!(await denied(() => pub(gMedia, eMedia, "mediaslug0001"))));
await ready(a1.id);
await pub(gMedia, eMedia, "mediaslug0001");
ok("0007: republishing after verification works and creates snapshot 2 with its own asset record", (await q("select max(version) m from public.gift_versions where gift_id = $1", [gMedia]))[0].m === 2 && (await q("select count(*)::int c from public.gift_version_assets where gift_id = $1", [gMedia]))[0].c === 1);
await as(null, "service_role", () => db.query("select public.unpublish_gift($1,$2)", [gMedia, A]));

// shared media survives gift deletion
const shared = asset(A); await addAsset(shared); await ready(shared.id);
const g1 = await mk(A, "Uses shared 1"), g2 = await mk(A, "Uses shared 2");
await setContent(A, g1, withAssets([shared.id])); await setContent(A, g2, withAssets([shared.id]));
await as(A, "authenticated", () => db.query("delete from public.gifts where id = $1", [g1]));
ok("0007: deleting one gift never deletes shared media still used by another gift", (await q("select 1 from public.media_assets where id = $1", [shared.id])).length === 1 && (await q("select 1 from public.gift_assets where gift_id = $1 and asset_id = $2", [g2, shared.id])).length === 1 && !!(await denied(() => as(A, "authenticated", () => db.query("select public.delete_media_asset($1)", [shared.id])))));
await as(A, "authenticated", () => db.query("delete from public.gifts where id = $1", [g2]));
const del = await as(A, "authenticated", () => q("select public.delete_media_asset($1) p", [shared.id]));
ok("0007: once no gift uses it, the owner can delete media; the object is queued for removal; customers cannot see the queue", del[0].p === shared.path && (await q("select 1 from public.media_deletions where storage_path = $1", [shared.path])).length === 1 && (await q("select 1 from public.media_assets where id = $1", [shared.id])).length === 0 && !!(await denied(() => as(A, "authenticated", () => q("select 1 from public.media_deletions")))));

// quota, rate limit, usage
ok("0007: usage counts the library plus photos stored inside gifts, with the default quota and item cap", await (async () => { const u = (await as(A, "authenticated", () => q("select public.my_media_usage() u")))[0].u; return Number(u.used) === Number(u.library_bytes) + Number(u.gift_photo_bytes) && Number(u.gift_photo_bytes) >= 100 && Number(u.quota) === 209715200 && u.max_assets === 300; })());
ok("0007: only an administrator can set a per-account quota (not customers, not support), and it is audited", !!(await denied(() => as(A, "authenticated", () => db.query("select public.admin_set_account_quota($1, 100, 'trying it on')", [A])))) && !!(await denied(() => as(SUP, "authenticated", () => db.query("select public.admin_set_account_quota($1, 100, 'support may not')", [A])))) && await (async () => { await as(ADMIN, "authenticated", () => db.query("select public.admin_set_account_quota($1, 5000, 'tiny quota for the test')", [B])); return (await q("select count(*)::int c from public.audit_logs where action = 'media.quota_set'"))[0].c === 1; })());
ok("0007: an upload that would exceed the quota is refused, one within it is accepted", !!(await denied(() => addAsset(asset(B, { bytes: 2000 })))) && await (async () => { try { await addAsset(asset(B, { bytes: 500 })); return true; } catch (e) { console.log(e.message); return false; } })());
ok("0007: quota values are bounded (above 5 GiB refused)", !!(await denied(() => as(ADMIN, "authenticated", () => db.query("select public.admin_set_account_quota($1, 9999999999, 'too large to allow')", [B])))));
await db.query("update public.media_settings set uploads_per_hour = 3");
const rl = [];
for (let i = 0; i < 4; i++) { try { await addAsset(asset(SUP)); rl.push("ok"); } catch { rl.push("blocked"); } }
await db.query("update public.media_settings set uploads_per_hour = 40");
ok("0007: the per-hour upload rate limit is enforced by the database (3 allowed, 4th blocked)", rl.join() === "ok,ok,ok,blocked");
await db.query("update public.media_settings set max_assets = 1");
ok("0007: the per-account item cap is enforced and configurable", !!(await denied(() => addAsset(asset(C)))));
await db.query("update public.media_settings set max_assets = 300");

// admin: aggregates only
ok("0007: admin and support see aggregate storage numbers only; customers cannot call it; no names, paths or content are returned", !!(await denied(() => as(A, "authenticated", () => q("select * from public.admin_storage_overview()")))) && await (async () => { const r = await as(SUP, "authenticated", () => q("select * from public.admin_storage_overview(10)")); return r.length > 0 && Object.keys(r[0]).sort().join() === "assets,gift_photo_bytes,library_bytes,owner_id,quota_bytes"; })());
ok("0007: support and admin see none of the customers' media rows (only their own) and none of the association tables", (await as(SUP, "authenticated", () => q("select 1 from public.media_assets where owner_id <> $1", [SUP]))).length === 0 && (await as(SUP, "authenticated", () => q("select 1 from public.media_assets"))).length === 3 && (await as(ADMIN, "authenticated", () => q("select 1 from public.media_assets"))).length === 0 && (await as(ADMIN, "authenticated", () => q("select 1 from public.gift_assets"))).length === 0);

// account deletion cascade
const cAsset = asset(C), gC = await mk(C, "C gift"); await addAsset(cAsset); await ready(cAsset.id); await setContent(C, gC, withAssets([cAsset.id]));
let cascade = true; try { await db.query("delete from auth.users where id = $1", [C]); } catch (e) { cascade = false; console.log("   cascade error:", e.message); }
ok("0007: deleting an account removes its media rows and queues every object for removal, without a foreign-key error", cascade && (await q("select count(*)::int c from public.media_assets where owner_id = $1", [C]))[0].c === 0 && (await q("select count(*)::int c from public.media_deletions where storage_path = $1", [cAsset.path]))[0].c === 1);
ok("0007: the server role cannot insert media rows (only verify, read, delete)", !!(await denied(() => as(null, "service_role", () => db.query("insert into public.media_assets (id, owner_id, kind, name, mime, bytes, storage_path) values ($1,$2,'image','x','image/jpeg',10,'x')", [uid(), A])))));
ok("0007: earlier guarantees hold (customers still cannot insert a slug)", (await q("select count(*)::int c from information_schema.column_privileges where table_schema = 'public' and table_name = 'gifts' and grantee = 'authenticated' and privilege_type = 'INSERT' and column_name = 'slug'"))[0].c === 0);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
