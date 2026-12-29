/**
 * V5.9.2 database checks (migration 0011): email attempt safety. PGlite is single-connection, so concurrent claims are modelled as interleaved sequential calls; true multi-session SKIP LOCKED behaviour is NOT exercised here.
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
const WORKER = "mail-aaaa1111", WORKER2 = "mail-bbbb2222";
const claim = (w = WORKER, n = 10) => svc(() => q("select * from public.claim_due_emails($1,$2)", [n, w]));
const begin = (id, w = WORKER) => svc(() => q("select public.email_begin_attempt($1,$2) ok", [id, w])).then((r) => r[0].ok);
const outcome = (id, o, extra = {}) => svc(() => q("select public.email_record_outcome($1,$2,$3,$4,$5,$6,$7,$8)", [id, o, extra.pid ?? null, extra.acc ?? null, extra.rej ?? null, "250 ok", extra.err ?? null, extra.via ?? "worker"]));
const row = async (id) => (await q("select status, delivery_state, attempts, locked_by, next_attempt_at > now() as future from public.email_outbox where id=$1", [id]))[0];
const age = (id, mins) => q("update public.email_outbox set locked_at = now() - ($2 || ' minutes')::interval, attempt_started_at = case when attempt_started_at is null then null else now() - ($2 || ' minutes')::interval end where id=$1", [id, String(mins)]);
const reset = () => q("delete from public.email_outbox");
let n = 0; const mk = async (u = A) => enq(u, `welcome:v592-${++n}`);

import { execSync } from "node:child_process";
ok("migration 0011 exists and is unchanged since the V5.9.2 release commit", files.some((f) => f.startsWith("0011_")) && (() => { try { execSync("git diff --quiet e0dc836 -- supabase/migrations/0011_email_attempt_safety.sql"); return true; } catch { return false; } })());

// ---- 1. exclusive claim ----
await reset(); let id = await mk();
const c1 = await claim(); const c2 = await claim(WORKER2);
ok("a due message is claimed by exactly one of two workers", c1.length === 1 && c2.length === 0);
ok("a claimed message cannot be taken by the admin test path while locked", await fails(() => svc(() => q("select * from public.email_test_prepare($1,$2,$3)", [id, ADM, "alice@example.invalid"])), /being processed|not addressed|not eligible/));

// ---- 2. begin attempt is a compare-and-set owned by the claiming worker ----
ok("a worker that did not claim the row cannot begin an attempt", (await begin(id, WORKER2)) === false);
ok("the claiming worker may begin the attempt once", (await begin(id)) === true && (await row(id)).delivery_state === "attempting");
ok("a second begin on the same row is refused (no double send)", (await begin(id)) === false);

// ---- 3. THE HAZARD: crash after SMTP accepted, before the outcome was recorded ----
await age(id, 30);
ok("a started attempt with a stale lock is NOT re-claimable (this is the duplicate-email hazard)", (await claim(WORKER2)).length === 0);
ok("the admin test path cannot take it either", await fails(() => svc(() => q("select * from public.email_test_prepare($1,$2,$3)", [id, ADM, "alice@example.invalid"])), /./));
ok("recovery parks it as uncertain and abandoned", (await svc(() => q("select public.email_recover_interrupted() n")))[0].n === 1 && (await row(id)).delivery_state === "uncertain" && (await row(id)).status === "abandoned");
ok("an uncertain message is never claimed or begun again", (await claim(WORKER2)).length === 0 && (await begin(id, WORKER2)) === false);
ok("a recent in-flight attempt is not recovered prematurely", await (async () => { await reset(); const x = await mk(); await claim(); await begin(x); const r = (await svc(() => q("select public.email_recover_interrupted() n")))[0].n; return r === 0 && (await row(x)).delivery_state === "attempting"; })());

// ---- 4. claimed but never attempted: safely recoverable ----
await reset(); id = await mk(); await claim(WORKER); await age(id, 20);
const re = await claim(WORKER2);
ok("an abandoned claim with NO attempt started is safely re-claimed by another worker", re.length === 1 && (await row(id)).locked_by === WORKER2);
ok("the original (zombie) worker can no longer begin an attempt", (await begin(id, WORKER)) === false);
ok("the new owner can", (await begin(id, WORKER2)) === true);

// ---- 5. outcomes and retries ----
await reset(); id = await mk(); await claim(); await begin(id);
await outcome(id, "failed", { err: "connection refused" });
let r0 = await row(id);
ok("a failure before delivery schedules a retry in the future with exponential backoff", r0.status === "failed" && r0.delivery_state === "failed" && r0.future === true);
ok("it is not claimable until the backoff passes", (await claim()).length === 0);
await q("update public.email_outbox set next_attempt_at = now() - interval '1 second' where id=$1", [id]);
ok("after the backoff it is claimable again (an eligible failure, nothing was sent)", (await claim()).length === 1);
const delays = []; for (let k = 2; k <= 5; k++) { await begin(id); await outcome(id, "failed", { err: "x" }); delays.push((await q("select extract(epoch from next_attempt_at - now())::int s from public.email_outbox where id=$1", [id]))[0].s); await q("update public.email_outbox set next_attempt_at = now() - interval '1 second' where id=$1", [id]); await claim(); }
ok("backoff grows with each attempt", delays.every((d, i) => i === 0 || d > delays[i - 1]), JSON.stringify(delays));
await begin(id); await outcome(id, "failed", { err: "x" });
ok("retries are capped: after 6 attempts the message is abandoned", (await row(id)).status === "abandoned" && (await row(id)).attempts >= 6);
await q("update public.email_outbox set next_attempt_at = now() - interval '1 second' where id=$1", [id]);
ok("an exhausted message is never claimed again", (await claim()).length === 0);

// ---- 6. rejection, ambiguity ----
await reset(); id = await mk(); await claim(); await begin(id); await outcome(id, "rejected", { err: "550 no such user" });
ok("a permanent rejection is abandoned, never retried", (await row(id)).delivery_state === "smtp_rejected" && (await claim()).length === 0);
await reset(); id = await mk(); await claim(); await begin(id); await outcome(id, "uncertain", { err: "timeout after DATA" });
ok("an ambiguous outcome is parked as uncertain, never retried", (await row(id)).delivery_state === "uncertain" && (await claim()).length === 0);

// ---- 7. accepted and mailbox-confirmed are final ----
await reset(); id = await mk(); await claim(); await begin(id); await outcome(id, "accepted", { pid: "<m1@mail.invalid>", acc: ["a***@e***.invalid"], rej: [] });
ok("accepted messages are never claimed", (await row(id)).status === "sent" && (await claim()).length === 0);
ok("accepted messages cannot be requeued", await fails(() => svc(() => q("select public.email_admin_requeue($1,$2,$3)", [id, ADM, "wanting to resend this one"])), /cannot be resent/));
await svc(() => q("select public.email_confirm_mailbox($1,$2)", [id, ADM]));
const before = await q("select delivery_state, mailbox_confirmed_at, provider_message_id, sent_at from public.email_outbox where id=$1", [id]);
await db.exec(readFileSync(new URL("0011_email_attempt_safety.sql", dir), "utf8")); // re-applying the migration must not disturb existing evidence
const after = await q("select delivery_state, mailbox_confirmed_at, provider_message_id, sent_at from public.email_outbox where id=$1", [id]);
ok("a mailbox-confirmed record is preserved byte for byte (migration is idempotent)", JSON.stringify(before) === JSON.stringify(after) && after[0].delivery_state === "mailbox_confirmed");
ok("a mailbox-confirmed message cannot be requeued, claimed or begun", await fails(() => svc(() => q("select public.email_admin_requeue($1,$2,$3)", [id, ADM, "wanting to resend this one"])), /cannot be resent/) && (await claim()).length === 0 && (await begin(id)) === false);
ok("recovery never touches a sent or confirmed row", (await svc(() => q("select public.email_recover_interrupted(interval '0 minutes') n")))[0].n === 0);
ok("an outcome cannot be rewritten on a sent row", (await (async () => { await outcome(id, "failed", { err: "late" }); return (await row(id)).status; })()) === "sent");

// ---- 8. admin test vs worker ----
await reset(); id = await mk(TEST);
const prep = (await svc(() => q("select * from public.email_test_prepare($1,$2,$3)", [id, ADM, APPROVED])))[0];
const won = await svc(() => q("select * from public.email_test_claim($1,$2,$3,$4)", [id, prep.confirmation, ADM, APPROVED]));
ok("the controlled test claims the row (attempting)", won.length === 1 && (await row(id)).delivery_state === "attempting");
ok("the scheduled worker cannot claim a row the admin test is sending", (await claim(WORKER2)).length === 0 && (await begin(id, WORKER2)) === false);
await reset(); id = await mk(TEST); await claim(WORKER);
const prep2 = await svc(() => q("select * from public.email_test_prepare($1,$2,$3)", [id, ADM, APPROVED])).catch(() => null);
ok("conversely the test cannot take a row a worker already claimed", prep2 === null);
await reset(); id = await mk(TEST); const p3 = (await svc(() => q("select * from public.email_test_prepare($1,$2,$3)", [id, ADM, APPROVED])))[0]; await claim(WORKER);
ok("a test confirmation prepared BEFORE a worker claimed the row cannot then claim it", (await svc(() => q("select * from public.email_test_claim($1,$2,$3,$4)", [id, p3.confirmation, ADM, APPROVED]))).length === 0);

// ---- 9. admin review and explicit requeue ----
await reset(); id = await mk(); await claim(); await begin(id); await outcome(id, "uncertain", { err: "timeout after DATA" });
ok("support cannot see the review queue", await fails(() => svc(() => q("select * from public.email_review_queue($1,10)", [SUP])), /not available/));
const rq = await svc(() => q("select * from public.email_review_queue($1,10)", [ADM]));
ok("an administrator sees the uncertain message with a masked recipient and no content", rq.length === 1 && rq[0].delivery_state === "uncertain" && /\*\*\*/.test(rq[0].recipient_masked) && !("payload" in rq[0]));
ok("support cannot requeue", await fails(() => svc(() => q("select public.email_admin_requeue($1,$2,$3)", [id, SUP, "support trying to resend"])), /not available/));
ok("a requeue needs a written reason", await fails(() => svc(() => q("select public.email_admin_requeue($1,$2,$3)", [id, ADM, "short"])), /reason/));
ok("a customer cannot call requeue at all", await fails(() => as(A, "authenticated", () => q("select public.email_admin_requeue($1,$2,$3)", [id, A, "customer attempt at resend"])), /permission denied/));
ok("an administrator may requeue with a reason; it is audited with the previous state", await (async () => { await svc(() => q("select public.email_admin_requeue($1,$2,$3)", [id, ADM, "Confirmed with recipient: nothing arrived"])); const a = (await q("select meta from public.audit_logs where action='email.requeue' and entity_id=$1", [id]))[0]; return !!a && a.meta.previous_state === "uncertain" && /nothing arrived/.test(a.meta.reason); })());
ok("after an explicit requeue it is claimable again", (await claim()).length === 1);
await reset(); id = await mk(); await claim(); await begin(id);
ok("an attempt still in progress cannot be requeued", await fails(() => svc(() => q("select public.email_admin_requeue($1,$2,$3)", [id, ADM, "trying while it is sending"])), /in progress/));

// ---- 10. access ----
for (const fn of ["email_begin_attempt(gen_random_uuid(), 'x')", "email_recover_interrupted()", "email_review_queue('" + ADM + "', 5)", "claim_due_emails(1, 'x')"]) {
  ok(`a customer cannot execute ${fn.split("(")[0]}`, await fails(() => as(A, "authenticated", () => q(`select * from public.${fn}`)), /permission denied/));
  ok(`anonymous cannot execute ${fn.split("(")[0]}`, await fails(() => as(null, "anon", () => q(`select * from public.${fn}`)), /permission denied/));
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
