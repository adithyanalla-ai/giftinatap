-- Tap For Surprise 0009 (V5.9): transactional email outbox, pack-workspace archive, enquiry operations.
-- ADDITIVE ONLY: no existing table is dropped or rewritten, no existing policy is weakened, no existing grant is widened.
-- NOT applied to any project by the application or by CI. The owner applies it manually (docs/v5.9-cinematic-publishing-delivery.md).
-- Verified locally against an in-process Postgres by tests/db/v59.local.mjs (a local database test, not a check of the hosted project).
-- Verification SQL and rollback guidance are at the end of this file.

-- ============================================================================================================================
-- 1. Pack workspace archive: hide a pack from the active list without touching its gifts (no cascade, no deletion).
-- ============================================================================================================================
alter table public.pack_workspaces add column if not exists archived_at timestamptz;
-- Customers already hold UPDATE on pack_workspaces (0005) and RLS limits it to their own rows; archived_at needs no new grant.

-- ============================================================================================================================
-- 2. Transactional email outbox. Written by the server (service role) only. The recipient address is resolved from auth.users or the
--    enquiry AT SEND TIME and never stored in this table, so it cannot go stale or leak through an admin read.
-- ============================================================================================================================
create table if not exists public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  template text not null check (template in ('welcome', 'gift_published', 'gift_unpublished', 'gift_republished', 'rsvp_received', 'support_ack', 'operational')),
  recipient_user_id uuid references auth.users (id) on delete cascade,
  enquiry_id uuid references public.enquiries (id) on delete cascade,
  dedupe_key text not null check (char_length(dedupe_key) between 8 and 160),
  payload jsonb not null default '{}'::jsonb check (pg_column_size(payload) < 4096),
  status notification_status not null default 'pending',
  attempts smallint not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  locked_at timestamptz,
  locked_by text,
  provider_message_id text check (provider_message_id is null or char_length(provider_message_id) <= 200),
  last_error text check (last_error is null or char_length(last_error) <= 300),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  constraint email_outbox_one_recipient check (num_nonnulls(recipient_user_id, enquiry_id) = 1),
  constraint email_outbox_dedupe unique (dedupe_key),                                   -- one email per event, however many times the event fires
  constraint email_outbox_sent_has_proof check (status <> 'sent' or (sent_at is not null and provider_message_id is not null))
);
create index if not exists email_outbox_due_idx on public.email_outbox (next_attempt_at) where status in ('pending', 'failed');
alter table public.email_outbox enable row level security;
-- Administrators can READ the queue (to see what failed); nobody writes through a policy.
drop policy if exists email_outbox_admin_read on public.email_outbox;
create policy email_outbox_admin_read on public.email_outbox for select using (public.has_role('admin'));
revoke all on public.email_outbox from public, anon, authenticated;
grant select on public.email_outbox to authenticated;      -- RLS above limits it to administrators
grant select, insert, update on public.email_outbox to service_role;

-- Enqueue is idempotent: the same event (same dedupe key) is accepted once and ignored afterwards.
create or replace function public.enqueue_email(p_template text, p_user uuid, p_enquiry uuid, p_dedupe text, p_payload jsonb default '{}'::jsonb) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  insert into public.email_outbox (template, recipient_user_id, enquiry_id, dedupe_key, payload)
  values (p_template, p_user, p_enquiry, p_dedupe, coalesce(p_payload, '{}'::jsonb))
  on conflict (dedupe_key) do nothing returning id into v;
  return v;                                                                              -- null when the event was already queued
end $$;

-- Claim due rows with SKIP LOCKED so two workers never take the same row; a lock older than 5 minutes is treated as abandoned by a crashed worker.
create or replace function public.claim_due_emails(p_limit integer, p_worker text)
  returns table (id uuid, template text, to_email text, payload jsonb, attempts smallint)
  language plpgsql security definer set search_path = public as $$
begin
  return query
  with due as (
    select o.id from public.email_outbox o
    where o.status in ('pending', 'failed') and o.next_attempt_at <= now() and (o.locked_at is null or o.locked_at < now() - interval '5 minutes')
    order by o.next_attempt_at limit greatest(1, least(p_limit, 25)) for update skip locked),
  upd as (
    update public.email_outbox o set locked_at = now(), locked_by = left(p_worker, 60), attempts = o.attempts + 1
    from due where o.id = due.id returning o.*)
  select u.id, u.template, coalesce((select au.email::text from auth.users au where au.id = u.recipient_user_id), (select e.email from public.enquiries e where e.id = u.enquiry_id)),
         u.payload, u.attempts
  from upd u;
end $$;

-- A row becomes 'sent' ONLY with the provider's own acknowledgement id. Failure schedules an exponential retry; after 6 attempts it is abandoned.
-- A sent row never changes again.
create or replace function public.finish_email(p_id uuid, p_ok boolean, p_provider_id text, p_error text) returns void
  language plpgsql security definer set search_path = public as $$
declare a smallint;
begin
  select o.attempts into a from public.email_outbox o where o.id = p_id for update;
  if not found then return; end if;
  if p_ok then
    if p_provider_id is null or btrim(p_provider_id) = '' then raise exception 'a provider acknowledgement is required to mark an email sent'; end if;
    update public.email_outbox set status = 'sent', sent_at = now(), provider_message_id = left(p_provider_id, 200), last_error = null, locked_at = null, locked_by = null where id = p_id and status <> 'sent';
  elsif a >= 6 then
    update public.email_outbox set status = 'abandoned', last_error = left(coalesce(p_error, 'failed'), 300), locked_at = null, locked_by = null where id = p_id and status <> 'sent';
  else
    update public.email_outbox set status = 'failed', last_error = left(coalesce(p_error, 'failed'), 300), next_attempt_at = now() + (interval '1 minute' * power(2, a)), locked_at = null, locked_by = null where id = p_id and status <> 'sent';
  end if;
end $$;
revoke all on function public.enqueue_email(text, uuid, uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.claim_due_emails(integer, text) from public, anon, authenticated;
revoke all on function public.finish_email(uuid, boolean, text, text) from public, anon, authenticated;
grant execute on function public.enqueue_email(text, uuid, uuid, text, jsonb) to service_role;
grant execute on function public.claim_due_emails(integer, text) to service_role;
grant execute on function public.finish_email(uuid, boolean, text, text) to service_role;

-- ============================================================================================================================
-- 3. Enquiry operations: status, assignment and internal notes. Written by audited server actions (service role) only.
--    No retention period is invented: nothing here deletes or expires anything.
-- ============================================================================================================================
alter table public.enquiries add column if not exists status text not null default 'new' check (status in ('new', 'in_progress', 'resolved', 'spam'));
alter table public.enquiries add column if not exists assigned_to uuid references auth.users (id) on delete set null;
alter table public.enquiries add column if not exists status_updated_at timestamptz;
create index if not exists enquiries_status_idx on public.enquiries (status, created_at desc);

create table if not exists public.enquiry_notes (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.enquiries (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists enquiry_notes_enquiry_idx on public.enquiry_notes (enquiry_id, created_at);
alter table public.enquiry_notes enable row level security;
drop policy if exists enquiry_notes_staff_read on public.enquiry_notes;
create policy enquiry_notes_staff_read on public.enquiry_notes for select using (public.has_role('admin') or public.has_role('support'));
revoke all on public.enquiry_notes from public, anon, authenticated;
grant select on public.enquiry_notes to authenticated;      -- RLS limits it to staff
grant select, insert on public.enquiry_notes to service_role;

create or replace function public.admin_update_enquiry(p_id uuid, p_status text, p_assignee uuid, p_actor uuid) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if p_status is not null and p_status not in ('new', 'in_progress', 'resolved', 'spam') then raise exception 'invalid status'; end if;
  if not exists (select 1 from public.user_roles r where r.user_id = p_actor and r.role in ('admin', 'support')) then raise exception 'not available'; end if;
  if p_assignee is not null and not exists (select 1 from public.user_roles r where r.user_id = p_assignee and r.role in ('admin', 'support')) then raise exception 'assignee must be staff'; end if;
  update public.enquiries set status = coalesce(p_status, status), assigned_to = case when p_assignee is null and p_status is not null then assigned_to else p_assignee end, status_updated_at = now() where id = p_id;
  if not found then raise exception 'not found'; end if;
  insert into public.audit_logs (actor_id, action, entity, entity_id, meta) values (p_actor, 'enquiry.update', 'enquiry', p_id::text, jsonb_build_object('status', p_status, 'assignee', p_assignee));
end $$;
create or replace function public.admin_add_enquiry_note(p_id uuid, p_body text, p_actor uuid) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if not exists (select 1 from public.user_roles r where r.user_id = p_actor and r.role in ('admin', 'support')) then raise exception 'not available'; end if;
  insert into public.enquiry_notes (enquiry_id, author_id, body) values (p_id, p_actor, btrim(p_body)) returning id into v;
  insert into public.audit_logs (actor_id, action, entity, entity_id, meta) values (p_actor, 'enquiry.note', 'enquiry', p_id::text, jsonb_build_object('note_id', v));
  return v;
end $$;
revoke all on function public.admin_update_enquiry(uuid, text, uuid, uuid) from public, anon, authenticated;
revoke all on function public.admin_add_enquiry_note(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.admin_update_enquiry(uuid, text, uuid, uuid) to service_role;
grant execute on function public.admin_add_enquiry_note(uuid, text, uuid) to service_role;

-- ============================================================================================================================
-- Verification (read-only; run after applying; every query below should return the stated result):
--   select count(*) from information_schema.columns where table_name = 'pack_workspaces' and column_name = 'archived_at';                -- 1
--   select relrowsecurity from pg_class where relname in ('email_outbox', 'enquiry_notes');                                              -- t, t
--   select has_table_privilege('authenticated', 'public.email_outbox', 'insert');                                                       -- f
--   select has_function_privilege('authenticated', 'public.claim_due_emails(integer,text)', 'execute');                                 -- f
--   select has_function_privilege('service_role', 'public.claim_due_emails(integer,text)', 'execute');                                  -- t
--   select count(*) from public.enquiries where status <> 'new';                                                                         -- 0 right after applying
-- Rollback (only if nothing else depends on it; data in these objects is lost):
--   drop function if exists public.admin_add_enquiry_note(uuid, text, uuid); drop function if exists public.admin_update_enquiry(uuid, text, uuid, uuid);
--   drop table if exists public.enquiry_notes;
--   alter table public.enquiries drop column if exists status, drop column if exists assigned_to, drop column if exists status_updated_at;
--   drop function if exists public.finish_email(uuid, boolean, text, text); drop function if exists public.claim_due_emails(integer, text); drop function if exists public.enqueue_email(text, uuid, uuid, text, jsonb);
--   drop table if exists public.email_outbox;
--   alter table public.pack_workspaces drop column if exists archived_at;
