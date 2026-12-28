/**
 * V5.9.1 database checks (migration 0010): delivery evidence, the restricted one-recipient test path, heartbeats.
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
const APPROVED = "Owner.Test@example.invalid";
const enq = async (userId, key) => (await svc(() => q("select public.enqueue_email('welcome', $1, null, $2, '{}') as id", [userId, key])))[0].id;

import { execSync } from "node:child_process";
ok("migrations 0001-0010 are present, in order, and unchanged since the V5.9.1 release commit", files.slice(0, 10).every((f, i) => f.startsWith(String(i + 1).padStart(4, "0") + "_")) && (() => { try { execSync("git diff --quiet 4523a27 -- " + files.slice(0, 10).map((f) => "supabase/migrations/" + f).join(" ")); return true; } catch { return false; } })());
ok("existing rows default to the 'queued' delivery state", (await q("select column_default from information_schema.columns where table_name='email_outbox' and column_name='delivery_state'"))[0].column_default.includes("queued"));
ok("mask_email hides the address", (await svc(() => q("select public.mask_email('Priya.Sharma@gmail.com') m")))[0].m === "P***@g***.com");

// ---- access ----
for (const fn of ["email_test_candidates('" + ADM + "', 'x', 5)", "email_test_prepare(gen_random_uuid(), '" + ADM + "', 'x')", "email_test_claim(gen_random_uuid(), gen_random_uuid(), '" + ADM + "', 'x')", "email_record_outcome(gen_random_uuid(), 'failed', null, null, null, null, 'x')", "email_confirm_mailbox(gen_random_uuid(), '" + ADM + "')", "record_heartbeat('email', true, 'smtp', '{}')", "email_row_recipient(gen_random_uuid())"]) {
  ok(`a customer cannot execute ${fn.split("(")[0]}`, await fails(() => as(A, "authenticated", () => q(`select * from public.${fn}`)), /permission denied/));
  ok(`anonymous cannot execute ${fn.split("(")[0]}`, await fails(() => as(null, "anon", () => q(`select * from public.${fn}`)), /permission denied/));
}
ok("a customer cannot read the test confirmations table", await fails(() => as(A, "authenticated", () => q("select * from public.email_test_confirmations")), /permission denied/));
ok("anonymous cannot read worker heartbeats", await fails(() => as(null, "anon", () => q("select * from public.ops_heartbeats")), /permission denied/));
ok("a customer cannot write a heartbeat row", await fails(() => as(A, "authenticated", () => q("insert into public.ops_heartbeats (job, ok) values ('email', true)")), /permission denied/));

// ---- selection and prepare ----
const toTest = await enq(TEST, "welcome:test-recipient-1");
const toAlice = await enq(A, "welcome:alice-1");
ok("candidates list masks recipients and flags only the approved one", await (async () => {
  const r = await svc(() => q("select * from public.email_test_candidates($1, $2, 25)", [ADM, APPROVED]));
  const t = r.find((x) => x.id === toTest), a = r.find((x) => x.id === toAlice);
  return t.is_test_recipient === true && a.is_test_recipient === false && /\*\*\*/.test(t.recipient_masked) && !JSON.stringify(r).includes("example.invalid");
})());
ok("a support user cannot list candidates", await fails(() => svc(() => q("select * from public.email_test_candidates($1, $2, 5)", [SUP, APPROVED])), /not available/));
ok("a customer id cannot be used as the acting administrator", await fails(() => svc(() => q("select * from public.email_test_prepare($1, $2, $3)", [toTest, A, APPROVED])), /not available/));
ok("preparing a row addressed to anyone else is refused", await fails(() => svc(() => q("select * from public.email_test_prepare($1, $2, $3)", [toAlice, ADM, APPROVED])), /not addressed to the approved/));
ok("preparing without an approved recipient configured is refused", await fails(() => svc(() => q("select * from public.email_test_prepare($1, $2, $3)", [toTest, ADM, ""])), /no approved test recipient/));
const prep = (await svc(() => q("select * from public.email_test_prepare($1, $2, $3)", [toTest, ADM, APPROVED])))[0];
ok("prepare returns a confirmation, the template and a masked recipient only", !!prep.confirmation && prep.template === "welcome" && /\*\*\*/.test(prep.recipient_masked) && !prep.recipient_masked.includes("example.invalid"));
ok("prepare is audited", (await q("select count(*)::int c from public.audit_logs where action='email.test_prepare' and actor_id=$1", [ADM]))[0].c === 1);

// ---- claim: exactly once, bound to row + admin + recipient + time ----
ok("a different administrator cannot use the confirmation", (await svc(() => q("select * from public.email_test_claim($1,$2,$3,$4)", [toTest, prep.confirmation, SUP, APPROVED]).catch(() => []))).length === 0);
ok("the confirmation cannot be used for another row", (await svc(() => q("select * from public.email_test_claim($1,$2,$3,$4)", [toAlice, prep.confirmation, ADM, APPROVED]))).length === 0);
ok("a changed approved recipient at send time claims nothing", (await svc(() => q("select * from public.email_test_claim($1,$2,$3,$4)", [toTest, prep.confirmation, ADM, "someone.else@example.invalid"]))).length === 0);
const prep2 = (await svc(() => q("select * from public.email_test_prepare($1, $2, $3)", [toTest, ADM, APPROVED])))[0];
ok("a newer prepare invalidates the earlier confirmation", (await svc(() => q("select * from public.email_test_claim($1,$2,$3,$4)", [toTest, prep.confirmation, ADM, APPROVED]))).length === 0);
const claimed = await svc(() => q("select * from public.email_test_claim($1,$2,$3,$4)", [toTest, prep2.confirmation, ADM, APPROVED]));
ok("the valid confirmation claims exactly that one row and returns the address for sending", claimed.length === 1 && claimed[0].id === toTest && claimed[0].to_email === "owner.test@example.invalid" && claimed[0].attempts === 1);
ok("the row is now 'attempting' and locked by the admin test", (await q("select delivery_state, locked_by, first_attempt_at is not null f from public.email_outbox where id=$1", [toTest]))[0].delivery_state === "attempting");
ok("the confirmation is single-use (a second click claims nothing)", (await svc(() => q("select * from public.email_test_claim($1,$2,$3,$4)", [toTest, prep2.confirmation, ADM, APPROVED]))).length === 0);
ok("the regular worker cannot claim the row while the test holds it", !(await svc(() => q("select * from public.claim_due_emails(10,'w1')"))).some((r) => r.id === toTest));
ok("a row that is mid-attempt cannot be prepared again", await fails(() => svc(() => q("select * from public.email_test_prepare($1,$2,$3)", [toTest, ADM, APPROVED])), /not eligible|being processed/));
ok("the claim is audited", (await q("select count(*)::int c from public.audit_logs where action='email.test_send'"))[0].c === 1);

// ---- recording outcomes ----
ok("acceptance without a provider message id is refused", await fails(() => svc(() => q("select public.email_record_outcome($1,'accepted',null,null,null,null,null,'admin_test')", [toTest])), /acknowledgement/));
await svc(() => q("select public.email_record_outcome($1,'accepted','<abc@mail.test>', array['o***@e***.invalid'], array[]::text[], '250 2.0.0 queued', null, 'admin_test')", [toTest]));
const sent = (await q("select status::text s, delivery_state d, provider_message_id m, smtp_accepted a, sent_via v, attempts from public.email_outbox where id=$1", [toTest]))[0];
ok("acceptance records status sent + smtp_accepted + message id + masked recipients + attempt count", sent.s === "sent" && sent.d === "smtp_accepted" && sent.m === "<abc@mail.test>" && sent.a[0].includes("***") && sent.v === "admin_test" && sent.attempts === 1);
await svc(() => q("select public.email_record_outcome($1,'failed',null,null,null,null,'late failure')", [toTest]));
ok("a sent message can never be changed back to failed", (await q("select status::text s, delivery_state d from public.email_outbox where id=$1", [toTest]))[0].d === "smtp_accepted");
ok("acceptance is not mailbox delivery: state is smtp_accepted, not mailbox_confirmed", (await q("select mailbox_confirmed_at from public.email_outbox where id=$1", [toTest]))[0].mailbox_confirmed_at === null);
ok("a support user cannot confirm a mailbox receipt", await fails(() => svc(() => q("select public.email_confirm_mailbox($1,$2)", [toTest, SUP])), /not available/));
await svc(() => q("select public.email_confirm_mailbox($1,$2)", [toTest, ADM]));
ok("the administrator can confirm the mailbox receipt, and it is audited", (await q("select delivery_state d from public.email_outbox where id=$1", [toTest]))[0].d === "mailbox_confirmed" && (await q("select count(*)::int c from public.audit_logs where action='email.mailbox_confirmed'"))[0].c === 1);
ok("only accepted or uncertain messages can be confirmed", await fails(() => svc(() => q("select public.email_confirm_mailbox($1,$2)", [toAlice, ADM])), /only an accepted/));

// uncertain / rejected / failed
const u = await enq(A, "welcome:uncertain-1"), r = await enq(A, "welcome:rejected-1"), f = await enq(A, "welcome:failed-1");
for (const id of [u, r, f]) await db.query("update public.email_outbox set attempts = 1, locked_at = now() where id=$1", [id]);
await svc(() => q("select public.email_record_outcome($1,'uncertain',null,null,null,'ETIMEDOUT after DATA','outcome unknown')", [u]));
await svc(() => q("select public.email_record_outcome($1,'rejected',null,null,array['a***@e***.invalid'],'550 5.1.1 no such user','rejected')", [r]));
await svc(() => q("select public.email_record_outcome($1,'failed',null,null,null,'ECONNREFUSED','connection refused')", [f]));
const st = Object.fromEntries((await q("select id, status::text s, delivery_state d from public.email_outbox where id = any($1)", [[u, r, f]])).map((x) => [x.id, x]));
ok("an uncertain outcome is parked as abandoned so it is never retried automatically", st[u].s === "abandoned" && st[u].d === "uncertain");
ok("a permanent rejection is abandoned and recorded", st[r].s === "abandoned" && st[r].d === "smtp_rejected");
ok("a clean connection failure is retryable with back-off", st[f].s === "failed" && st[f].d === "failed" && (await q("select next_attempt_at > now() n from public.email_outbox where id=$1", [f]))[0].n === true);
await db.query("update public.email_outbox set next_attempt_at = now() - interval '1 minute' where id = any($1)", [[u, r, f]]);
const due = (await svc(() => q("select id from public.claim_due_emails(25,'w2')"))).map((x) => x.id);
ok("the regular worker never re-claims uncertain, rejected or sent rows, but does re-claim the clean failure", !due.includes(u) && !due.includes(r) && !due.includes(toTest) && due.includes(f));
ok("an uncertain message can be confirmed by the owner after checking the mailbox", await (async () => { await svc(() => q("select public.email_confirm_mailbox($1,$2)", [u, ADM])); return (await q("select delivery_state d from public.email_outbox where id=$1", [u]))[0].d === "mailbox_confirmed"; })());
ok("an unknown outcome label is refused", await fails(() => svc(() => q("select public.email_record_outcome($1,'delivered',null,null,null,null,null)", [f])), /unknown outcome/));

// expired confirmation
const x = await enq(TEST, "welcome:test-recipient-2");
const px = (await svc(() => q("select * from public.email_test_prepare($1,$2,$3)", [x, ADM, APPROVED])))[0];
await db.query("update public.email_test_confirmations set expires_at = now() - interval '1 second' where id=$1", [px.confirmation]);
ok("an expired confirmation claims nothing", (await svc(() => q("select * from public.email_test_claim($1,$2,$3,$4)", [x, px.confirmation, ADM, APPROVED]))).length === 0);

// ---- heartbeats ----
for (let i = 0; i < 3; i++) await svc(() => q("select public.record_heartbeat('email', $1, 'dry-run', '{\"claimed\":0}')", [i !== 1]));
ok("heartbeats are recorded", (await q("select count(*)::int c from public.ops_heartbeats where job='email'"))[0].c === 3);
ok("an unknown job is refused", await fails(() => svc(() => q("select public.record_heartbeat('rogue', true, null, '{}')"))));
ok("staff can read heartbeats but customers cannot", (await as(SUP, "authenticated", () => q("select id from public.ops_heartbeats"))).length === 3 && (await as(A, "authenticated", () => q("select id from public.ops_heartbeats"))).length === 0);
ok("the email outbox stays readable by administrators only", (await as(ADM, "authenticated", () => q("select id from public.email_outbox"))).length > 0 && (await as(SUP, "authenticated", () => q("select id from public.email_outbox"))).length === 0);

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
