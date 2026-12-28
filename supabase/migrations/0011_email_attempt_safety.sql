-- 0011: email attempt safety. ADDITIVE. Replaces one function (claim_due_emails) and adds five. Does not alter any existing row.
--
-- THE PROBLEM THIS CLOSES
-- 0009 treats a lock older than five minutes as "abandoned by a crashed worker" and lets another worker claim the row again. That is safe only
-- if the crashed worker had NOT yet handed the message to the SMTP server. If a worker is killed (timeout, deploy, crash, database error)
-- AFTER the server accepted the message but BEFORE the outcome was written, the row still looks claimable and the recipient gets a second copy.
-- SMTP offers no way to ask "did you deliver message X?", so this cannot be solved by retrying more cleverly. It is solved by recording, in the
-- database and BEFORE the SMTP call, that an attempt has started. An interrupted started attempt is then NEVER retried automatically: it
-- becomes 'uncertain' and waits for an administrator.
--
-- LIFECYCLE (delivery_state)            who moves it
--   queued          -> claim_due_emails (claimed, not attempted yet; a stale claim is safely re-claimable)
--   queued/failed   -> attempting       email_begin_attempt (worker) / email_test_claim (admin test); both are atomic compare-and-set
--   attempting      -> smtp_accepted | smtp_rejected | failed | uncertain       email_record_outcome (0010)
--   attempting (older than 10 min, no outcome) -> uncertain (status abandoned)   email_recover_interrupted
--   failed          -> claimable again after the exponential backoff, up to 6 attempts, then abandoned (0010 email_record_outcome)
--   uncertain / smtp_rejected / failed(abandoned) -> queued ONLY via email_admin_requeue (named administrator, written reason, audited)
--   smtp_accepted / mailbox_confirmed -> never claimable, never requeueable.
-- What this does NOT and cannot guarantee: exactly-once delivery. An administrator who requeues an 'uncertain' message accepts that the
-- recipient may receive it twice. SMTP acceptance is not mailbox delivery.

alter table public.email_outbox add column if not exists attempt_started_at timestamptz;
alter table public.email_outbox add column if not exists attempt_worker text;

-- 1. Claim: only rows with NO unresolved attempt (delivery_state queued or failed), under the retry limit, lock free or stale.
create or replace function public.claim_due_emails(p_limit integer, p_worker text)
  returns table (id uuid, template text, to_email text, payload jsonb, attempts smallint)
  language plpgsql security definer set search_path = public as $$
begin
  return query
  with due as (
    select o.id from public.email_outbox o
    where o.status in ('pending', 'failed') and o.delivery_state in ('queued', 'failed') and o.attempts < 6
      and o.next_attempt_at <= now() and (o.locked_at is null or o.locked_at < now() - interval '5 minutes')
    order by o.next_attempt_at limit greatest(1, least(p_limit, 25)) for update skip locked),
  upd as (
    update public.email_outbox o set locked_at = now(), locked_by = left(p_worker, 60), attempts = o.attempts + 1
    from due where o.id = due.id returning o.*)
  select u.id, u.template, coalesce((select au.email::text from auth.users au where au.id = u.recipient_user_id), (select e.email from public.enquiries e where e.id = u.enquiry_id)),
         u.payload, u.attempts
  from upd u;
end $$;

-- 2. Begin attempt: the worker must win this compare-and-set BEFORE it may call SMTP. False means "do not send".
create or replace function public.email_begin_attempt(p_id uuid, p_worker text) returns boolean
  language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update public.email_outbox set delivery_state = 'attempting', attempt_started_at = now(), attempt_worker = left(p_worker, 60), first_attempt_at = coalesce(first_attempt_at, now())
   where id = p_id and status in ('pending', 'failed') and delivery_state in ('queued', 'failed')
     and locked_by = left(p_worker, 60) and locked_at > now() - interval '5 minutes';
  get diagnostics n = row_count;
  return n = 1;
end $$;

-- 3. Interrupted attempts: started, never finished. NEVER retried automatically.
create or replace function public.email_recover_interrupted(p_stale interval default interval '10 minutes') returns integer
  language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update public.email_outbox set status = 'abandoned', delivery_state = 'uncertain', locked_at = null, locked_by = null,
         last_error = 'delivery attempt was interrupted before its outcome was recorded; the message may or may not have been delivered', last_attempt_at = now()
   where delivery_state = 'attempting' and status <> 'sent' and coalesce(attempt_started_at, locked_at, last_attempt_at, created_at) < now() - greatest(p_stale, interval '2 minutes');
  get diagnostics n = row_count;
  return n;
end $$;

-- 4. Administrator review queue (masked recipients; no message content).
create or replace function public.email_review_queue(p_actor uuid, p_limit integer default 50)
  returns table (id uuid, template text, status text, delivery_state text, attempts smallint, last_error text, last_attempt_at timestamptz, created_at timestamptz, recipient_masked text, retryable boolean)
  language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.user_roles r where r.user_id = p_actor and r.role = 'admin') then raise exception 'not available'; end if;
  return query select o.id, o.template, o.status::text, o.delivery_state, o.attempts, o.last_error, o.last_attempt_at, o.created_at, public.mask_email(public.email_row_recipient(o.id)),
                      (o.status in ('pending', 'failed') and o.delivery_state in ('queued', 'failed') and o.attempts < 6)
    from public.email_outbox o
   where o.delivery_state in ('uncertain', 'smtp_rejected', 'failed') or o.status = 'abandoned'
   order by coalesce(o.last_attempt_at, o.created_at) desc limit greatest(1, least(p_limit, 200));
end $$;

-- 5. Explicit, audited resend of a message whose outcome is uncertain, rejected or exhausted. Admin only (never support). A reason is mandatory.
create or replace function public.email_admin_requeue(p_id uuid, p_actor uuid, p_reason text) returns void
  language plpgsql security definer set search_path = public as $$
declare o public.email_outbox;
begin
  if not exists (select 1 from public.user_roles r where r.user_id = p_actor and r.role = 'admin') then raise exception 'not available'; end if;
  if p_reason is null or char_length(btrim(p_reason)) < 10 then raise exception 'a written reason of at least 10 characters is required'; end if;
  select * into o from public.email_outbox where id = p_id for update;
  if not found then raise exception 'not found'; end if;
  if o.delivery_state in ('smtp_accepted', 'mailbox_confirmed') or o.status = 'sent' then raise exception 'this message was accepted or confirmed; it cannot be resent'; end if;
  if o.delivery_state = 'attempting' and coalesce(o.attempt_started_at, o.locked_at, now()) > now() - interval '10 minutes' then raise exception 'an attempt is still in progress'; end if;
  update public.email_outbox set status = 'pending', delivery_state = 'queued', attempts = 0, next_attempt_at = now(), locked_at = null, locked_by = null,
         attempt_started_at = null, attempt_worker = null, last_error = null where id = p_id;
  insert into public.audit_logs (actor_id, action, entity, entity_id, meta)
    values (p_actor, 'email.requeue', 'email_outbox', p_id::text, jsonb_build_object('previous_state', o.delivery_state, 'previous_status', o.status, 'attempts', o.attempts, 'reason', left(btrim(p_reason), 300)));
end $$;

revoke all on function public.claim_due_emails(integer, text) from public, anon, authenticated;
revoke all on function public.email_begin_attempt(uuid, text) from public, anon, authenticated;
revoke all on function public.email_recover_interrupted(interval) from public, anon, authenticated;
revoke all on function public.email_review_queue(uuid, integer) from public, anon, authenticated;
revoke all on function public.email_admin_requeue(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.claim_due_emails(integer, text) to service_role;
grant execute on function public.email_begin_attempt(uuid, text) to service_role;
grant execute on function public.email_recover_interrupted(interval) to service_role;
grant execute on function public.email_review_queue(uuid, integer) to service_role;
grant execute on function public.email_admin_requeue(uuid, uuid, text) to service_role;

-- ========================================== VERIFICATION (run after applying; expected results in comments) ==========================================
--   select count(*) from information_schema.columns where table_name = 'email_outbox' and column_name in ('attempt_started_at', 'attempt_worker');            -- 2
--   select count(*) from pg_proc where proname in ('email_begin_attempt','email_recover_interrupted','email_review_queue','email_admin_requeue');           -- 4
--   select has_function_privilege('authenticated', 'public.email_begin_attempt(uuid,text)', 'execute');                                                      -- f
--   select has_function_privilege('anon', 'public.email_admin_requeue(uuid,uuid,text)', 'execute');                                                          -- f
--   select has_function_privilege('service_role', 'public.claim_due_emails(integer,text)', 'execute');                                                       -- t
--   select delivery_state, count(*) from public.email_outbox group by 1;      -- existing mailbox_confirmed / smtp_accepted rows are unchanged
--   select count(*) from public.email_outbox where delivery_state = 'attempting';                                                                            -- 0 unless an attempt is in flight right now
-- ================================================================ ROLLBACK ================================================================
-- Rolling back RESTORES the 0009 hazard (a stale lock can re-send an accepted message). Roll back the application first, keep 0010 evidence.
--   drop function if exists public.email_admin_requeue(uuid, uuid, text); drop function if exists public.email_review_queue(uuid, integer);
--   drop function if exists public.email_recover_interrupted(interval); drop function if exists public.email_begin_attempt(uuid, text);
--   -- restore the 0009 claim_due_emails body (see 0009), then:  alter table public.email_outbox drop column if exists attempt_started_at, drop column if exists attempt_worker;
-- Old application + new migration: SAFE. The old worker (V5.9.1) still claims through claim_due_emails, never calls email_begin_attempt, and therefore
-- sends without marking 'attempting': a crash then leaves a stale 'queued' lock (the 0009 behaviour). Deploy the new application promptly after 0011.
-- New application + old schema: the worker detects the missing function and refuses real delivery (dry-run is unaffected).
