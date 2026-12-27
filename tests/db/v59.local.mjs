/**
 * V5.9 database checks (migration 0009). Runs ALL migrations in order against an in-process Postgres (PGlite) with the same
 * Supabase auth/storage stub the main harness uses. No real project, no credentials:  node tests/db/v59.local.mjs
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
await db.query("insert into auth.users (id, email, email_confirmed_at) values ($1,'alice@example.invalid', now()), ($2,'bob@example.invalid', now()), ($3,'admin@example.invalid', now()), ($4,'support@example.invalid', now())", [A, B, ADM, SUP]);
await db.query("insert into public.user_roles (user_id, role) values ($1,'admin'), ($2,'support')", [ADM, SUP]);

// ---- pack archive ----
const pack = (await q("select id from public.products where kind = 'pack' limit 1"))[0];
let wsId = null;
if (pack) {
  wsId = (await q("insert into public.pack_workspaces (owner_id, pack_id, name) values ($1,$2,'My pack') returning id", [A, pack.id]))[0].id;
  ok("owner can archive their own pack workspace", await as(A, "authenticated", async () => (await db.query("update public.pack_workspaces set archived_at = now() where id = $1", [wsId])).affectedRows === 1));
  ok("another customer cannot archive it (0 rows)", await as(B, "authenticated", async () => (await db.query("update public.pack_workspaces set archived_at = null where id = $1", [wsId])).affectedRows === 0));
  ok("archiving deleted nothing: the row is still there and archived", (await q("select archived_at is not null as a from public.pack_workspaces where id = $1", [wsId]))[0].a === true);
  ok("owner can restore it", await as(A, "authenticated", async () => (await db.query("update public.pack_workspaces set archived_at = null where id = $1", [wsId])).affectedRows === 1));
} else ok("pack product seed exists for the archive test", false, "no pack product");

// ---- email outbox: access ----
ok("a customer cannot insert into the email outbox", await fails(() => as(A, "authenticated", () => db.query("insert into public.email_outbox (template, recipient_user_id, dedupe_key) values ('welcome',$1,'welcome:forged-1')", [A])), /permission denied|row-level/));
ok("a customer reads nothing from the email outbox", await as(A, "authenticated", async () => (await q("select id from public.email_outbox")).length === 0));
ok("anonymous callers have no access to the email outbox", await fails(() => as(null, "anon", () => q("select id from public.email_outbox")), /permission denied/));
for (const fn of ["enqueue_email('welcome', null, null, 'welcome:xxxxxxx', '{}')", "claim_due_emails(5, 'w')", "finish_email(gen_random_uuid(), true, 'x', null)"])
  ok(`a customer cannot execute ${fn.split("(")[0]}`, await fails(() => as(A, "authenticated", () => q(`select * from public.${fn}`)), /permission denied/));
ok("anonymous cannot execute claim_due_emails", await fails(() => as(null, "anon", () => q("select * from public.claim_due_emails(5,'w')")), /permission denied/));

// ---- enqueue idempotency ----
const first = await as("00000000-0000-0000-0000-000000000000", "service_role", () => q("select public.enqueue_email('gift_published', $1, null, 'published:g1:v1', '{\"name\":\"Mia\"}') as id", [A]));
const second = await as("00000000-0000-0000-0000-000000000000", "service_role", () => q("select public.enqueue_email('gift_published', $1, null, 'published:g1:v1', '{\"name\":\"Mia\"}') as id", [A]));
ok("first enqueue creates a row", !!first[0].id);
ok("the same event enqueued again creates nothing (idempotent)", second[0].id === null && (await q("select count(*)::int c from public.email_outbox where dedupe_key = 'published:g1:v1'"))[0].c === 1);
ok("a row needs exactly one recipient", await fails(() => db.query("insert into public.email_outbox (template, dedupe_key) values ('welcome','welcome:no-recipient')"), /check/) && await fails(() => db.query("insert into public.email_outbox (template, recipient_user_id, dedupe_key) values ('bogus-template',$1,'bogus:xxxxxxxx')", [A]), /check/));
ok("oversized payloads are refused", await fails(() => db.query("insert into public.email_outbox (template, recipient_user_id, dedupe_key, payload) values ('welcome',$1,'big:xxxxxxxxxx',$2::jsonb)", [A, JSON.stringify({ x: "y".repeat(5000) })]), /check/));

// ---- claim, locking ----
const svc = (fn) => as("00000000-0000-0000-0000-000000000000", "service_role", fn);
const c1 = await svc(() => q("select * from public.claim_due_emails(10, 'worker-1')"));
ok("a worker claims the due row and receives the address resolved from the account", c1.length === 1 && c1[0].to_email === "alice@example.invalid" && c1[0].attempts === 1);
const c2 = await svc(() => q("select * from public.claim_due_emails(10, 'worker-2')"));
ok("a second worker cannot claim a row that is locked", c2.length === 0);
ok("the stored row never contains the email address", !(await q("select row_to_json(o)::text t from public.email_outbox o")).some((r) => /alice@example/.test(r.t)));

// ---- finish: never sent without proof ----
ok("marking sent without a provider acknowledgement is refused", await fails(() => svc(() => q("select public.finish_email($1, true, null, null)", [c1[0].id])), /acknowledgement/));
ok("a refused attempt left the row unsent", (await q("select status from public.email_outbox where id = $1", [c1[0].id]))[0].status === "pending");
await svc(() => q("select public.finish_email($1, false, null, 'smtp 451 try later')", [c1[0].id]));
const afterFail = (await q("select status, next_attempt_at > now() as later, last_error from public.email_outbox where id = $1", [c1[0].id]))[0];
ok("a failure schedules a retry later and records the error", afterFail.status === "failed" && afterFail.later === true && /451/.test(afterFail.last_error));
ok("a failed row is not due yet (backoff respected)", (await svc(() => q("select * from public.claim_due_emails(10,'w')"))).length === 0);
await db.query("update public.email_outbox set next_attempt_at = now() - interval '1 second' where id = $1", [c1[0].id]);
const again = await svc(() => q("select * from public.claim_due_emails(10,'worker-1')"));
ok("after the backoff the row is claimable again with attempts incremented", again.length === 1 && again[0].attempts === 2);
await svc(() => q("select public.finish_email($1, true, '<provider-id-1>', null)", [again[0].id]));
const done = (await q("select status, provider_message_id, sent_at is not null s from public.email_outbox where id = $1", [again[0].id]))[0];
ok("success with an acknowledgement marks it sent and stores the provider id", done.status === "sent" && done.provider_message_id === "<provider-id-1>" && done.s);
await svc(() => q("select public.finish_email($1, false, null, 'late failure report')", [again[0].id]));
ok("a sent email can never go back to failed", (await q("select status from public.email_outbox where id = $1", [again[0].id]))[0].status === "sent");
ok("a sent row cannot be delivered twice (never claimable)", (await svc(() => q("select * from public.claim_due_emails(10,'w')"))).length === 0);
ok("database refuses a 'sent' row without proof", await fails(() => db.query("update public.email_outbox set status = 'sent', provider_message_id = null where id = $1", [again[0].id]).then(() => db.query("insert into public.email_outbox (template, recipient_user_id, dedupe_key, status) values ('welcome',$1,'noproof:xxxxxxxx','sent')", [A])), /check/));

// ---- abandon after 6 attempts ----
const ab = (await svc(() => q("select public.enqueue_email('welcome', $1, null, 'welcome:abandon-me', '{}') id", [B])))[0].id;
for (let i = 1; i <= 6; i++) { await db.query("update public.email_outbox set next_attempt_at = now() - interval '1 second', locked_at = null where id = $1", [ab]); await svc(() => q("select * from public.claim_due_emails(5,'w')")); await svc(() => q("select public.finish_email($1,false,null,'boom')", [ab])); }
ok("after 6 failed attempts the email is abandoned, not retried forever", (await q("select status, attempts from public.email_outbox where id = $1", [ab]))[0].status === "abandoned");
// stale lock recovery
const st = (await svc(() => q("select public.enqueue_email('welcome', $1, null, 'welcome:stale-lock1', '{}') id", [B])))[0].id;
await svc(() => q("select * from public.claim_due_emails(5,'crashed-worker')"));
ok("a row locked by a live worker is skipped", (await svc(() => q("select * from public.claim_due_emails(5,'w2')"))).length === 0);
await db.query("update public.email_outbox set locked_at = now() - interval '6 minutes' where id = $1", [st]);
ok("a lock from a crashed worker (older than 5 minutes) is recovered", (await svc(() => q("select * from public.claim_due_emails(5,'w2')"))).some((r) => r.id === st));
// admin read
ok("an administrator can read the queue (RLS)", await as(ADM, "authenticated", async () => (await q("select id from public.email_outbox")).length >= 3));
ok("support cannot read the email queue", await as(SUP, "authenticated", async () => (await q("select id from public.email_outbox")).length === 0));

// ---- enquiry operations ----
const enq = (await q("insert into public.enquiries (request_key, type, name, email, message, source_page, privacy_acknowledged) values ('rk-v59-0001','contact','Zed','zed@example.invalid','hello','/contact',true) returning id"))[0].id;
ok("a new enquiry starts as 'new' and unassigned", (await q("select status, assigned_to from public.enquiries where id = $1", [enq]))[0].status === "new");
ok("a customer cannot call the enquiry functions", await fails(() => as(A, "authenticated", () => q("select public.admin_update_enquiry($1,'resolved',null,$2)", [enq, A])), /permission denied/));
ok("anonymous cannot read enquiry notes", await fails(() => as(null, "anon", () => q("select * from public.enquiry_notes")), /permission denied/));
ok("an actor without a staff role is refused even through the service role", await fails(() => svc(() => q("select public.admin_update_enquiry($1,'resolved',null,$2)", [enq, A])), /not available/));
await svc(() => q("select public.admin_update_enquiry($1,'in_progress',$2,$2)", [enq, SUP]));
const e1 = (await q("select status, assigned_to, status_updated_at is not null u from public.enquiries where id = $1", [enq]))[0];
ok("staff can set status and assign to another staff member", e1.status === "in_progress" && e1.assigned_to === SUP && e1.u);
ok("assignment to a non-staff account is refused", await fails(() => svc(() => q("select public.admin_update_enquiry($1,null,$2,$3)", [enq, A, ADM])), /assignee must be staff/));
ok("an invalid status is refused", await fails(() => svc(() => q("select public.admin_update_enquiry($1,'archived',null,$2)", [enq, ADM])), /invalid status/));
const note = (await svc(() => q("select public.admin_add_enquiry_note($1,'  Called back, waiting for photos  ',$2) id", [enq, SUP])))[0].id;
ok("an internal note is stored trimmed", (await q("select body from public.enquiry_notes where id = $1", [note]))[0].body === "Called back, waiting for photos");
ok("staff can read notes, customers cannot", await as(SUP, "authenticated", async () => (await q("select id from public.enquiry_notes")).length === 1) && await as(A, "authenticated", async () => (await q("select id from public.enquiry_notes")).length === 0));
ok("status changes and notes are audited", (await q("select count(*)::int c from public.audit_logs where action in ('enquiry.update','enquiry.note') and entity_id = $1", [enq]))[0].c === 2);
ok("an empty or oversized note is refused", await fails(() => svc(() => q("select public.admin_add_enquiry_note($1,'   ',$2)", [enq, SUP])), /check/) && await fails(() => svc(() => q("select public.admin_add_enquiry_note($1,$3,$2)", [enq, SUP, "n".repeat(2001)])), /check/));
ok("deleting the enquiry removes its notes (no orphans) and invents no retention", (await db.query("delete from public.enquiries where id = $1", [enq])).affectedRows === 1 && (await q("select count(*)::int c from public.enquiry_notes where enquiry_id = $1", [enq]))[0].c === 0);

// ---- earlier protections still hold ----
ok("existing notification outbox is untouched by 0009 (still admin-only read)", await as(A, "authenticated", async () => (await q("select id from public.notification_outbox")).length === 0));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
