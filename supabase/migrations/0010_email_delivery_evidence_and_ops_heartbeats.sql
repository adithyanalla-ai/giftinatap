-- GiftInATap / Tap For Surprise 0010: delivery evidence for the email outbox, a restricted one-recipient test path, and worker heartbeats.
-- ADDITIVE ONLY. Nothing from 0001-0009 is altered or dropped. Not applied automatically: the owner reviews and applies it.
--
-- 1. email_outbox gets a precise delivery_state (what we actually know) next to the existing status:
--      queued -> attempting -> smtp_accepted | smtp_rejected | failed | uncertain -> mailbox_confirmed (owner says it arrived)
--    "smtp_accepted" means the mail server took the message. It is NOT proof of mailbox delivery; only the owner can confirm that.
--    An AMBIGUOUS outcome (for example a timeout after the message body was sent) is recorded as 'uncertain' and the row is parked as
--    'abandoned', so no worker ever retries it automatically and risks a duplicate message.
-- 2. A restricted test path: an administrator prepares ONE selected row addressed to the ONE approved test recipient, then confirms
--    within two minutes. The recipient address is never supplied by a client: it is resolved inside the database and compared with the
--    approved address that the server passes in from its own configuration.
-- 3. ops_heartbeats: one row per worker execution, so the System Status page can show what actually ran rather than what is configured.
-- ============================================================================================================================

-- ---------- 1. delivery evidence ----------
alter table public.email_outbox add column if not exists delivery_state text not null default 'queued'
  check (delivery_state in ('queued', 'attempting', 'smtp_accepted', 'smtp_rejected', 'failed', 'uncertain', 'mailbox_confirmed'));
alter table public.email_outbox add column if not exists first_attempt_at timestamptz;
alter table public.email_outbox add column if not exists last_attempt_at timestamptz;
-- Masked addresses only (a***@e***.com): enough to see who a message went to without copying personal data into a second place.
alter table public.email_outbox add column if not exists smtp_accepted text[] check (smtp_accepted is null or cardinality(smtp_accepted) <= 10);
alter table public.email_outbox add column if not exists smtp_rejected text[] check (smtp_rejected is null or cardinality(smtp_rejected) <= 10);
alter table public.email_outbox add column if not exists smtp_response text check (smtp_response is null or char_length(smtp_response) <= 200);
alter table public.email_outbox add column if not exists sent_via text check (sent_via is null or sent_via in ('worker', 'admin_test'));
alter table public.email_outbox add column if not exists mailbox_confirmed_at timestamptz;
alter table public.email_outbox add column if not exists mailbox_confirmed_by uuid references auth.users (id) on delete set null;

-- Short-lived, single-use confirmation for the test path. Written and read only by the server role.
create table if not exists public.email_test_confirmations (
  id uuid primary key default gen_random_uuid(),
  outbox_id uuid not null references public.email_outbox (id) on delete cascade,
  admin_id uuid not null references auth.users (id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists email_test_confirmations_outbox_idx on public.email_test_confirmations (outbox_id);
alter table public.email_test_confirmations enable row level security;
revoke all on public.email_test_confirmations from public, anon, authenticated;
grant select, insert, update on public.email_test_confirmations to service_role;

create or replace function public.mask_email(p text) returns text language sql immutable set search_path = public as $$
  select case when p is null or position('@' in p) < 2 or position('.' in split_part(p, '@', 2)) < 2 then '***'
    else left(split_part(p, '@', 1), 1) || '***@' || left(split_part(p, '@', 2), 1) || '***.' || regexp_replace(split_part(p, '@', 2), '^.*\.', '') end $$;

-- The address a row would be sent to, resolved from the account or the enquiry (never stored on the row).
create or replace function public.email_row_recipient(p_id uuid) returns text language sql stable security definer set search_path = public as $$
  select coalesce((select au.email::text from auth.users au where au.id = o.recipient_user_id), (select e.email from public.enquiries e where e.id = o.enquiry_id))
  from public.email_outbox o where o.id = p_id $$;

-- Rows an administrator may choose from: masked recipient, and whether it is addressed to the approved test recipient.
create or replace function public.email_test_candidates(p_actor uuid, p_allowed text, p_limit integer default 25)
  returns table (id uuid, template text, status text, delivery_state text, attempts smallint, created_at timestamptz, recipient_masked text, is_test_recipient boolean, provider_message_id text, last_error text, mailbox_confirmed_at timestamptz)
  language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.user_roles r where r.user_id = p_actor and r.role = 'admin') then raise exception 'not available'; end if;
  return query select o.id, o.template, o.status::text, o.delivery_state, o.attempts, o.created_at, public.mask_email(public.email_row_recipient(o.id)),
    (p_allowed is not null and lower(btrim(coalesce(public.email_row_recipient(o.id), ''))) = lower(btrim(p_allowed))), o.provider_message_id, o.last_error, o.mailbox_confirmed_at
    from public.email_outbox o order by o.created_at desc limit greatest(1, least(p_limit, 50));
end $$;

-- Step 1: the administrator selects one row. It must be addressed to the approved test recipient and not already sent or in flight.
create or replace function public.email_test_prepare(p_id uuid, p_actor uuid, p_allowed text) returns table (confirmation uuid, template text, recipient_masked text, expires_at timestamptz)
  language plpgsql security definer set search_path = public as $$
declare o record; to_addr text; c uuid; exp timestamptz := now() + interval '2 minutes';
begin
  if not exists (select 1 from public.user_roles r where r.user_id = p_actor and r.role = 'admin') then raise exception 'not available'; end if;
  if p_allowed is null or btrim(p_allowed) = '' then raise exception 'no approved test recipient is configured'; end if;
  select * into o from public.email_outbox where email_outbox.id = p_id;
  if o.id is null then raise exception 'not found'; end if;
  if o.status not in ('pending', 'failed') or o.delivery_state not in ('queued', 'failed') then raise exception 'this email is not eligible for a test send'; end if;
  if o.locked_at is not null and o.locked_at > now() - interval '5 minutes' then raise exception 'this email is being processed'; end if;
  to_addr := public.email_row_recipient(p_id);
  if to_addr is null or lower(btrim(to_addr)) <> lower(btrim(p_allowed)) then raise exception 'this email is not addressed to the approved test recipient'; end if;
  update public.email_test_confirmations set used_at = now() where outbox_id = p_id and used_at is null;   -- only the newest confirmation can be used
  insert into public.email_test_confirmations (outbox_id, admin_id, expires_at) values (p_id, p_actor, exp) returning id into c;
  insert into public.audit_logs (actor_id, action, entity, entity_id, meta) values (p_actor, 'email.test_prepare', 'email_outbox', p_id::text, jsonb_build_object('template', o.template));
  return query select c, o.template, public.mask_email(to_addr), exp;
end $$;

-- Step 2: the administrator confirms. ONE atomic statement claims exactly that row; a second worker, a second click or a stale
-- confirmation gets zero rows and sends nothing.
create or replace function public.email_test_claim(p_id uuid, p_confirmation uuid, p_actor uuid, p_allowed text)
  returns table (id uuid, template text, to_email text, payload jsonb, attempts smallint)
  language plpgsql security definer set search_path = public as $$
declare c record; to_addr text; got uuid;
begin
  if not exists (select 1 from public.user_roles r where r.user_id = p_actor and r.role = 'admin') then raise exception 'not available'; end if;
  update public.email_test_confirmations set used_at = now()
    where email_test_confirmations.id = p_confirmation and outbox_id = p_id and admin_id = p_actor and used_at is null and expires_at > now() returning * into c;
  if c.id is null then return; end if;                                                       -- expired, already used or someone else's
  to_addr := public.email_row_recipient(p_id);
  if p_allowed is null or to_addr is null or lower(btrim(to_addr)) <> lower(btrim(p_allowed)) then return; end if;   -- recipient re-checked at the moment of sending
  update public.email_outbox o set locked_at = now(), locked_by = 'admin-test', attempts = o.attempts + 1, delivery_state = 'attempting',
         first_attempt_at = coalesce(o.first_attempt_at, now()), last_attempt_at = now()
    where o.id = (select x.id from public.email_outbox x where x.id = p_id and x.status in ('pending', 'failed') and x.delivery_state in ('queued', 'failed')
                  and (x.locked_at is null or x.locked_at < now() - interval '5 minutes') for update skip locked)
    returning o.id into got;
  if got is null then return; end if;
  insert into public.audit_logs (actor_id, action, entity, entity_id, meta) values (p_actor, 'email.test_send', 'email_outbox', p_id::text, '{}'::jsonb);
  return query select o.id, o.template, to_addr, o.payload, o.attempts from public.email_outbox o where o.id = got;
end $$;

-- Records what the mail server actually said. outcome: accepted | rejected | failed | uncertain.
create or replace function public.email_record_outcome(p_id uuid, p_outcome text, p_provider_id text, p_accepted text[], p_rejected text[], p_response text, p_error text, p_via text default 'worker')
  returns void language plpgsql security definer set search_path = public as $$
declare a smallint;
begin
  if p_outcome not in ('accepted', 'rejected', 'failed', 'uncertain') then raise exception 'unknown outcome'; end if;
  select o.attempts into a from public.email_outbox o where o.id = p_id for update;
  if not found then return; end if;
  if p_outcome = 'accepted' then
    if p_provider_id is null or btrim(p_provider_id) = '' then raise exception 'a provider acknowledgement is required to record acceptance'; end if;
    update public.email_outbox set status = 'sent', delivery_state = 'smtp_accepted', sent_at = now(), provider_message_id = left(p_provider_id, 200), last_error = null,
      smtp_accepted = p_accepted, smtp_rejected = p_rejected, smtp_response = left(p_response, 200), sent_via = p_via, last_attempt_at = now(), locked_at = null, locked_by = null
      where id = p_id and status <> 'sent';
  elsif p_outcome = 'rejected' then                       -- permanent refusal by the server: never retried
    update public.email_outbox set status = 'abandoned', delivery_state = 'smtp_rejected', last_error = left(coalesce(p_error, 'rejected'), 300), smtp_accepted = p_accepted, smtp_rejected = p_rejected,
      smtp_response = left(p_response, 200), last_attempt_at = now(), locked_at = null, locked_by = null where id = p_id and status <> 'sent';
  elsif p_outcome = 'uncertain' then                      -- ambiguous: parked so nothing resends it automatically
    update public.email_outbox set status = 'abandoned', delivery_state = 'uncertain', last_error = left(coalesce(p_error, 'outcome unknown'), 300), smtp_response = left(p_response, 200),
      last_attempt_at = now(), locked_at = null, locked_by = null where id = p_id and status <> 'sent';
  elsif a >= 6 then
    update public.email_outbox set status = 'abandoned', delivery_state = 'failed', last_error = left(coalesce(p_error, 'failed'), 300), smtp_response = left(p_response, 200), last_attempt_at = now(), locked_at = null, locked_by = null where id = p_id and status <> 'sent';
  else                                                    -- clean failure before anything was transferred: safe to retry with back-off
    update public.email_outbox set status = 'failed', delivery_state = 'failed', last_error = left(coalesce(p_error, 'failed'), 300), smtp_response = left(p_response, 200),
      next_attempt_at = now() + (interval '1 minute' * power(2, a)), last_attempt_at = now(), locked_at = null, locked_by = null where id = p_id and status <> 'sent';
  end if;
end $$;

-- Only the owner (an administrator) can say a message reached a mailbox; acceptance alone never changes this.
create or replace function public.email_confirm_mailbox(p_id uuid, p_actor uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.user_roles r where r.user_id = p_actor and r.role = 'admin') then raise exception 'not available'; end if;
  update public.email_outbox set delivery_state = 'mailbox_confirmed', mailbox_confirmed_at = now(), mailbox_confirmed_by = p_actor
    where id = p_id and delivery_state in ('smtp_accepted', 'uncertain');
  if not found then raise exception 'only an accepted or uncertain message can be confirmed'; end if;
  insert into public.audit_logs (actor_id, action, entity, entity_id, meta) values (p_actor, 'email.mailbox_confirmed', 'email_outbox', p_id::text, '{}'::jsonb);
end $$;

-- ---------- 3. worker heartbeats ----------
create table if not exists public.ops_heartbeats (
  id bigint generated always as identity primary key,
  job text not null check (job in ('email', 'outbox', 'media_report', 'smtp_verify')),
  ok boolean not null,
  mode text check (mode is null or char_length(mode) <= 20),
  summary jsonb not null default '{}'::jsonb check (pg_column_size(summary) < 1024),
  at timestamptz not null default now()
);
create index if not exists ops_heartbeats_job_idx on public.ops_heartbeats (job, at desc);
alter table public.ops_heartbeats enable row level security;
drop policy if exists ops_heartbeats_admin_read on public.ops_heartbeats;
create policy ops_heartbeats_admin_read on public.ops_heartbeats for select using (public.has_role('admin') or public.has_role('support'));
revoke all on public.ops_heartbeats from public, anon, authenticated;
grant select on public.ops_heartbeats to authenticated;           -- RLS limits it to staff
grant select, insert on public.ops_heartbeats to service_role;
create or replace function public.record_heartbeat(p_job text, p_ok boolean, p_mode text, p_summary jsonb default '{}'::jsonb) returns void
  language plpgsql security definer set search_path = public as $$
begin
  insert into public.ops_heartbeats (job, ok, mode, summary) values (p_job, p_ok, left(p_mode, 20), coalesce(p_summary, '{}'::jsonb));
  -- operational metrics only: keep the latest 500 per job so the table cannot grow without bound
  delete from public.ops_heartbeats h where h.job = p_job and h.id < (select min(x.id) from (select id from public.ops_heartbeats where job = p_job order by id desc limit 500) x);
end $$;

-- ---------- grants for the new functions (server role only) ----------
revoke all on function public.mask_email(text) from public, anon, authenticated;
revoke all on function public.email_row_recipient(uuid) from public, anon, authenticated;
revoke all on function public.email_test_candidates(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.email_test_prepare(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.email_test_claim(uuid, uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.email_record_outcome(uuid, text, text, text[], text[], text, text, text) from public, anon, authenticated;
revoke all on function public.email_confirm_mailbox(uuid, uuid) from public, anon, authenticated;
revoke all on function public.record_heartbeat(text, boolean, text, jsonb) from public, anon, authenticated;
grant execute on function public.mask_email(text) to service_role;
grant execute on function public.email_row_recipient(uuid) to service_role;
grant execute on function public.email_test_candidates(uuid, text, integer) to service_role;
grant execute on function public.email_test_prepare(uuid, uuid, text) to service_role;
grant execute on function public.email_test_claim(uuid, uuid, uuid, text) to service_role;
grant execute on function public.email_record_outcome(uuid, text, text, text[], text[], text, text, text) to service_role;
grant execute on function public.email_confirm_mailbox(uuid, uuid) to service_role;
grant execute on function public.record_heartbeat(text, boolean, text, jsonb) to service_role;

-- ============================================================================================================================
-- Verification (read-only; run after applying; every query below should return the stated result):
--   select count(*) from information_schema.columns where table_name = 'email_outbox' and column_name in ('delivery_state','smtp_accepted','smtp_rejected','mailbox_confirmed_at');   -- 4
--   select relrowsecurity from pg_class where relname in ('email_test_confirmations', 'ops_heartbeats');                                  -- t, t
--   select has_table_privilege('authenticated', 'public.email_test_confirmations', 'select');                                              -- f
--   select has_table_privilege('authenticated', 'public.ops_heartbeats', 'insert');                                                        -- f
--   select has_function_privilege('authenticated', 'public.email_test_claim(uuid,uuid,uuid,text)', 'execute');                             -- f
--   select has_function_privilege('anon', 'public.email_record_outcome(uuid,text,text,text[],text[],text,text,text)', 'execute');          -- f
--   select has_function_privilege('service_role', 'public.email_test_claim(uuid,uuid,uuid,text)', 'execute');                              -- t
--   select count(*) from public.email_outbox where delivery_state <> 'queued';                                                             -- 0 right after applying (existing rows default to 'queued')
-- Rollback (data in these columns/tables is lost; nothing else depends on them):
--   drop function if exists public.record_heartbeat(text, boolean, text, jsonb); drop table if exists public.ops_heartbeats;
--   drop function if exists public.email_confirm_mailbox(uuid, uuid); drop function if exists public.email_record_outcome(uuid, text, text, text[], text[], text, text, text);
--   drop function if exists public.email_test_claim(uuid, uuid, uuid, text); drop function if exists public.email_test_prepare(uuid, uuid, text);
--   drop function if exists public.email_test_candidates(uuid, text, integer); drop function if exists public.email_row_recipient(uuid); drop function if exists public.mask_email(text);
--   drop table if exists public.email_test_confirmations;
--   alter table public.email_outbox drop column if exists delivery_state, drop column if exists first_attempt_at, drop column if exists last_attempt_at, drop column if exists smtp_accepted,
--     drop column if exists smtp_rejected, drop column if exists smtp_response, drop column if exists sent_via, drop column if exists mailbox_confirmed_at, drop column if exists mailbox_confirmed_by;
