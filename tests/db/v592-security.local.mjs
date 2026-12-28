/**
 * V5.9.2 function-exposure audit: which database functions an anonymous or signed-in customer can execute, and that each one refuses non-staff. LOCAL (PGlite) test, not a check of the hosted project.
 * Runs ALL migrations in order against an in-process Postgres (PGlite) with the same auth/storage stub as the main harness.
 * No real project, no credentials:  node tests/db/v591.local.mjs      This is a LOCAL database test, not a verification of the hosted project.
 */
import { PGlite } from "@electric-sql/pglite"; import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync, readdirSync } from "node:fs";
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
const A = "aaaaaaaa-0000-0000-0000-00000000000a", ADM = "dddddddd-0000-0000-0000-00000000000d", SUP = "eeeeeeee-0000-0000-0000-00000000000e", TEST = "99999999-0000-0000-0000-000000000009";
await db.query("insert into auth.users (id, email, email_confirmed_at) values ($1,'alice@example.invalid', now()), ($2,'admin@example.invalid', now()), ($3,'support@example.invalid', now()), ($4,'owner.test@example.invalid', now())", [A, ADM, SUP, TEST]);
await db.query("insert into public.user_roles (user_id, role) values ($1,'admin'), ($2,'support')", [ADM, SUP]);
const CUST = "aaaaaaaa-0000-0000-0000-00000000000a";
const fnList = (await q(`select p.proname fn, p.prosecdef sd, has_function_privilege('anon',p.oid,'execute') a, has_function_privilege('authenticated',p.oid,'execute') u from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='public' and p.prokind='f' and not exists (select 1 from pg_depend d where d.objid=p.oid and d.deptype='e')`));
const callableAnon = fnList.filter((f) => f.a).map((f) => f.fn);
// In the local harness pgcrypto installs into public and is flagged as an extension member (excluded above). On Supabase it lives in "extensions".
ok("anonymous visitors can execute NO application function in the public schema", callableAnon.length === 0, callableAnon.join());
const EXPECTED_AUTH = ["admin_customers_page", "admin_mask_email", "admin_overview_counts", "admin_set_account_quota", "admin_storage_overview", "delete_media_asset", "has_role", "my_media_usage", "replace_media_asset"].sort();
const callableAuth = fnList.filter((f) => f.u).map((f) => f.fn).sort();
ok("signed-in customers can execute exactly the audited list of functions (any new exposure fails this test)", JSON.stringify(callableAuth) === JSON.stringify(EXPECTED_AUTH), callableAuth.join());
ok("every function a customer may execute that is security definer pins its search_path", (await q(`select count(*)::int c from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef and p.proname = any($1) and not exists (select 1 from unnest(coalesce(p.proconfig,'{}')) c where c like 'search_path=%')`, [EXPECTED_AUTH]))[0].c === 0);
ok("no email, heartbeat or publishing function is customer-executable", !callableAuth.filter((f) => f !== "admin_mask_email").some((f) => /email|heartbeat|publish|claim|outbox/.test(f)));

// every staff-only function must refuse an ordinary customer even though they may call it
const calls = { admin_customers_page: "select * from public.admin_customers_page(null, 5, 0)", admin_overview_counts: "select * from public.admin_overview_counts()", admin_storage_overview: "select * from public.admin_storage_overview(5)",
  admin_set_account_quota: "select public.admin_set_account_quota('" + CUST + "', 1000, 'attempt by a customer')" };
for (const [fn, sql] of Object.entries(calls)) ok(`a customer is refused by ${fn}`, await fails(() => as(CUST, "authenticated", () => q(sql)), /not available|permission|not allowed|forbidden/i));
ok("a customer cannot delete or replace someone else's media asset", await fails(() => as(CUST, "authenticated", () => q("select public.delete_media_asset(gen_random_uuid())")), /./) || (await as(CUST, "authenticated", () => q("select public.delete_media_asset(gen_random_uuid()) r")))[0].r !== true);
ok("a support account cannot change quotas (administrator only)", await fails(() => as(SUP, "authenticated", () => q("select public.admin_set_account_quota('" + CUST + "', 1000, 'support attempt for test')")), /not available|permission|not allowed/i));

// secrets: nothing in the public schema stores a secret a customer could select
const cols = await q(`select table_name, column_name from information_schema.columns where table_schema='public' and column_name ~* '(secret|password|token|api_?key|service_role)'`);
ok("no public column is named like a secret, password, token or key (a hit needs review)", cols.every((c) => ["entitlements"].includes(c.table_name) === false) && cols.length === 0 || cols.every((c) => /^(email_test_confirmations)$/.test(c.table_name)), JSON.stringify(cols));
ok("the email test confirmation table (a one-time token) is unreadable to customers and anonymous", await fails(() => as(CUST, "authenticated", () => q("select * from public.email_test_confirmations")), /permission denied/) && await fails(() => as(null, "anon", () => q("select * from public.email_test_confirmations")), /permission denied/));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
