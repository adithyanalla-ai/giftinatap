/**
 * V5.8 database checks (migration 0008). Runs ALL migrations in order against an in-process Postgres (PGlite) with the same
 * Supabase auth/storage stub the main harness uses. No real project, no credentials:  node tests/db/v58.local.mjs
 * This is a LOCAL database test, not a verification of the hosted project.
 */
import { PGlite } from "@electric-sql/pglite"; import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync, readdirSync } from "node:fs";
const setup = readFileSync(new URL("./rls.test.mjs", import.meta.url), "utf8").match(/await db\.exec\(`([\s\S]*?)`\);/)[1];
const db = new PGlite({ extensions: { pgcrypto } });
let pass = 0, fail = 0;
const ok = (n, c, d = "") => { if (c) { pass++; console.log("PASS ", n); } else { fail++; console.log("FAIL ", n, d); } };
await db.exec(setup);
const dir = new URL("../../supabase/migrations/", import.meta.url);
for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) await db.exec(readFileSync(new URL(f, dir), "utf8"));
const as = async (uid, role, fn) => { await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false);`); try { return await fn(); } finally { await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);"); } };
const q = async (sql, p) => (await db.query(sql, p)).rows;
const fails = async (fn, re = /./) => { try { await fn(); return false; } catch (e) { return re.test(e.message); } };
const A = "aaaaaaaa-0000-0000-0000-00000000000a", B = "bbbbbbbb-0000-0000-0000-00000000000b", ADM = "dddddddd-0000-0000-0000-00000000000d", SUP = "eeeeeeee-0000-0000-0000-00000000000e";
await db.query("insert into auth.users (id, email, email_confirmed_at) values ($1,'alice.verified@example.invalid', now()), ($2,'bob.pending@example.invalid', null), ($3,'admin@example.invalid', now()), ($4,'support@example.invalid', now())", [A, B, ADM, SUP]);
await db.query("insert into public.user_roles (user_id, role) values ($1,'admin'), ($2,'support')", [ADM, SUP]);
await db.query("update public.profiles set display_name = 'Alice 100%_Real' where id = $1", [A]);

// ---- profile ----
ok("owner can set their full name", await as(A, "authenticated", async () => (await db.query("update public.profiles set full_name = 'Alice Rao' where id = $1", [A])).affectedRows === 1));
ok("a customer cannot write columns that were not granted (no phone, no language, no id)", await fails(() => as(A, "authenticated", () => db.query("update public.profiles set created_at = now() where id = $1", [A])), /permission denied/));
ok("a full name over 80 characters is rejected", await fails(() => as(A, "authenticated", () => db.query("update public.profiles set full_name = $2 where id = $1", [A, "x".repeat(81)])), /check/));
ok("a customer cannot edit another customer's profile (0 rows)", await as(A, "authenticated", async () => (await db.query("update public.profiles set full_name = 'Hacked' where id = $1", [B])).affectedRows === 0));
ok("a customer cannot write the profile id column", await fails(() => as(A, "authenticated", () => db.query("update public.profiles set id = $2 where id = $1", [A, B])), /permission denied/));
ok("a customer cannot give themselves a role", await fails(() => as(A, "authenticated", () => db.query("insert into public.user_roles (user_id, role) values ($1,'admin')", [A])), /permission denied|row-level/));
ok("profile read is own-row only for customers", await as(A, "authenticated", async () => (await q("select id from public.profiles")).length === 1));

// ---- administrator customer list ----
ok("a customer cannot call admin_customers_page", await fails(() => as(A, "authenticated", () => q("select * from public.admin_customers_page()")), /not available/));
ok("a customer cannot call admin_overview_counts", await fails(() => as(A, "authenticated", () => q("select public.admin_overview_counts()")), /not available/));
ok("anonymous callers cannot execute the admin functions", await fails(() => as(null, "anon", () => q("select * from public.admin_customers_page()")), /permission denied/) && await fails(() => as(null, "anon", () => q("select public.admin_overview_counts()")), /permission denied/));
const page = await as(ADM, "authenticated", () => q("select * from public.admin_customers_page(null, 2, 0)"));
ok("admin gets a page of the requested size with the total", page.length === 2 && Number(page[0].total) === 4, JSON.stringify(page.map((p) => p.total)));
const all = await as(ADM, "authenticated", () => q("select * from public.admin_customers_page(null, 25, 0)"));
ok("emails are masked in the list (never the full address)", all.every((r) => r.email_masked && !r.email_masked.includes("alice.verified") && /^.\*+@/.test(r.email_masked)), JSON.stringify(all.map((r) => r.email_masked)));
ok("verification status is reported per customer", all.find((r) => r.id === A).email_confirmed === true && all.find((r) => r.id === B).email_confirmed === false);
ok("roles are listed, and every account has customer", all.find((r) => r.id === ADM).roles.join() === "admin,customer" && all.find((r) => r.id === B).roles.join() === "customer");
ok("the list exposes no password, token or hash column", !Object.keys(all[0]).some((k) => /pass|token|hash|secret/i.test(k)), Object.keys(all[0]).join());
ok("support may read the list too", (await as(SUP, "authenticated", () => q("select * from public.admin_customers_page()"))).length === 4);
ok("search by email prefix works", (await as(ADM, "authenticated", () => q("select * from public.admin_customers_page('alice.ver')"))).map((r) => r.id).join() === A);
ok("search by display name works", (await as(ADM, "authenticated", () => q("select * from public.admin_customers_page('100%_Real')"))).map((r) => r.id).join() === A);
ok("a bare percent sign does not match everyone (wildcards are escaped)", (await as(ADM, "authenticated", () => q("select * from public.admin_customers_page('%')"))).length === 1);
ok("search by account id prefix works", (await as(ADM, "authenticated", () => q("select * from public.admin_customers_page('bbbbbbbb')"))).map((r) => r.id).join() === B);
ok("offset pages through without repeats", (await as(ADM, "authenticated", async () => { const x = await q("select id from public.admin_customers_page(null, 2, 0)"); const y = await q("select id from public.admin_customers_page(null, 2, 2)"); return new Set([...x, ...y].map((r) => r.id)).size === 4; })));
ok("page size is capped at 100", (await as(ADM, "authenticated", () => q("select * from public.admin_customers_page(null, 100000, 0)"))).length <= 100);

// ---- overview counts ----
await db.query("insert into public.gifts (owner_id, template_id, name, content, status) values ($1,'little-memories','d1','{\"k\":1}','draft'), ($1,'little-memories','d2','{\"k\":1}','draft'), ($1,'little-memories','a1','{\"k\":1}','archived')", [A]);
const c = await as(ADM, "authenticated", async () => (await q("select public.admin_overview_counts() j"))[0].j);
ok("overview counts customers, verified and unverified correctly", c.customers === 4 && c.verified === 3 && c.unverified === 1, JSON.stringify(c));
ok("archived gifts are not counted as drafts", c.gifts_draft === 2 && c.gifts_archived === 1, JSON.stringify(c));
ok("no fabricated revenue figures: orders and entitlements are real row counts", c.orders === 0 && c.entitlements === 0);
const withGifts = await as(ADM, "authenticated", () => q("select * from public.admin_customers_page('alice.ver')"));
ok("per-customer gift count reflects real rows", Number(withGifts[0].gifts) === 3, String(withGifts[0].gifts));

// ---- pack workspace idempotency ----
const ws = (owner, cid) => as(owner, "authenticated", () => db.query("insert into public.pack_workspaces (owner_id, pack_id, name, client_pack_id) values ($1,'birthday-love-pack','Mine',$2) returning id", [owner, cid]));
await ws(A, "local-pack-0001");
ok("the same local pack cannot create a second workspace for the same owner", await fails(() => ws(A, "local-pack-0001"), /duplicate|unique/));
ok("another customer may use the same client id independently", !(await fails(() => ws(B, "local-pack-0001"))));
ok("a customer cannot see another customer's workspace", await as(B, "authenticated", async () => (await q("select owner_id from public.pack_workspaces")).every((r) => r.owner_id === B)));
ok("a customer cannot create a workspace owned by someone else", await fails(() => as(A, "authenticated", () => db.query("insert into public.pack_workspaces (owner_id, pack_id, name) values ($1,'birthday-love-pack','x')", [B])), /row-level/));
ok("a workspace cannot link a gift that belongs to another customer", await fails(async () => {
  const gB = (await db.query("insert into public.gifts (owner_id, template_id, name, content) values ($1,'little-birthday-surprise','b','{\"k\":1}') returning id", [B])).rows[0].id;
  const wsA = (await q("select id from public.pack_workspaces where owner_id = $1", [A]))[0].id;
  await as(A, "authenticated", () => db.query("insert into public.pack_workspace_gifts (workspace_id, slot, gift_id) values ($1,1,$2)", [wsA, gB]));
}, /another customer|row-level|violates/));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
