-- GiftInATap 0003: published snapshots, audit log, pack workspaces, idempotent draft import, outbox worker claim, hardening.
-- NOT applied to any project. Apply in order (0001, 0002, 0003) against the dedicated GiftInATap project only,
-- following docs/supabase-setup.md. Verified locally against an in-process Postgres by tests/db/rls.test.mjs.

-- ---------- hardening of 0001/0002 ----------

-- Every new auth user gets a profile and the default customer role. Roles above customer are granted by SQL only.
create or replace function public.handle_new_user() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
    values (new.id, nullif(left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 80), ''))
    on conflict (id) do nothing;
  insert into public.user_roles (user_id, role) values (new.id, 'customer') on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Owners may edit only content columns of their gifts. slug, status transitions to published, entitlement_id,
-- published_at and published_version_id can be written only by the server (service role) through the functions below.
revoke update on public.gifts from authenticated;
grant update (name, content, expires_at, status) on public.gifts to authenticated;

-- A media row must belong to a gift the caller owns (0001 only checked owner_id on the media row itself).
drop policy if exists media_owner on public.gift_media;
create policy media_owner on public.gift_media for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and exists (select 1 from public.gifts g where g.id = gift_id and g.owner_id = auth.uid()));

-- ---------- idempotent local-to-cloud draft import ----------
-- The browser keeps drafts under a client id. Importing the same local draft twice must not create two cloud drafts.
alter table public.gifts add column client_draft_id text check (client_draft_id is null or char_length(client_draft_id) between 8 and 64);
create unique index gifts_client_draft_uidx on public.gifts (owner_id, client_draft_id) where client_draft_id is not null;
-- client_draft_id is insert-only: it is not in the owner's column-level UPDATE grant above.

-- ---------- published snapshots ----------
-- A recipient sees an immutable snapshot, never the live draft. Editing a draft after publishing cannot alter a live gift.
create table public.gift_versions (
  id uuid primary key default gen_random_uuid(),
  gift_id uuid not null references public.gifts (id) on delete cascade,
  version integer not null check (version > 0),
  template_id text not null references public.templates (id),
  content jsonb not null check (pg_column_size(content) < 262144),
  created_at timestamptz not null default now(),
  unique (gift_id, version)
);
alter table public.gifts add column published_version_id uuid references public.gift_versions (id);
alter table public.gift_versions enable row level security;
create policy gift_versions_owner_read on public.gift_versions for select
  using (exists (select 1 from public.gifts g where g.id = gift_id and g.owner_id = auth.uid()));
create policy gift_versions_admin_read on public.gift_versions for select using (public.has_role('admin') or public.has_role('support'));
-- no write policies: only the publish function below writes snapshots.

-- ---------- audit log (append-only) ----------
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users (id) on delete set null,
  action text not null check (char_length(action) between 1 and 80),
  entity text not null check (char_length(entity) <= 40),
  entity_id text check (char_length(entity_id) <= 80),
  meta jsonb not null default '{}'::jsonb check (pg_column_size(meta) < 8192),
  created_at timestamptz not null default now()
);
create index audit_logs_entity_idx on public.audit_logs (entity, entity_id, created_at desc);
alter table public.audit_logs enable row level security;
create policy audit_admin_read on public.audit_logs for select using (public.has_role('admin'));
create or replace function public.audit_immutable() returns trigger language plpgsql as $$ begin raise exception 'audit_logs is append-only'; end $$;
create trigger audit_no_update before update or delete on public.audit_logs for each row execute function public.audit_immutable();
revoke insert, update, delete on public.audit_logs from authenticated, anon;

-- ---------- publish / unpublish (server-only, replace the 0002 version) ----------
drop function if exists public.publish_gift_with_entitlement(uuid, uuid, text);   -- 0002 returned void; this one returns the snapshot id
create or replace function public.publish_gift_with_entitlement(p_gift uuid, p_entitlement uuid, p_slug text) returns uuid
  language plpgsql security definer set search_path = public as $$
declare g record; e record; v int; vid uuid;
begin
  select * into g from public.gifts where id = p_gift for update;
  select * into e from public.entitlements where id = p_entitlement for update;
  if g.id is null or e.id is null then raise exception 'not found'; end if;
  if g.owner_id <> e.owner_id then raise exception 'entitlement belongs to another customer'; end if;
  if e.template_id <> g.template_id then raise exception 'entitlement is for a different experience'; end if;
  -- the same gift may be re-published (after an unpublish) with the entitlement it already consumed; nothing else may reuse it
  if not (e.status in ('unused','attached') and e.gift_id is null
       or e.status = 'unused' and e.gift_id = g.id
       or e.status = 'attached' and e.gift_id = g.id
       or e.status = 'consumed' and e.gift_id = g.id) then raise exception 'entitlement is not available'; end if;
  if g.slug is not null and g.slug <> p_slug then raise exception 'a published gift keeps its link'; end if;
  select coalesce(max(version), 0) + 1 into v from public.gift_versions where gift_id = g.id;
  insert into public.gift_versions (gift_id, version, template_id, content) values (g.id, v, g.template_id, g.content) returning id into vid;
  update public.entitlements set status = 'consumed', gift_id = g.id, consumed_at = coalesce(consumed_at, now()) where id = e.id;
  update public.gifts set entitlement_id = e.id, status = 'published', slug = p_slug, published_at = now(), published_version_id = vid where id = g.id;
  insert into public.audit_logs (actor_id, action, entity, entity_id, meta) values (g.owner_id, 'gift.publish', 'gift', g.id::text, jsonb_build_object('version', v, 'entitlement', e.id));
  return vid;
end $$;

create or replace function public.unpublish_gift(p_gift uuid, p_actor uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare g record;
begin
  select * into g from public.gifts where id = p_gift for update;
  if g.id is null then raise exception 'not found'; end if;
  if g.status <> 'published' then raise exception 'gift is not published'; end if;
  update public.gifts set status = 'unpublished' where id = g.id;
  insert into public.audit_logs (actor_id, action, entity, entity_id) values (p_actor, 'gift.unpublish', 'gift', g.id::text);
end $$;

revoke all on function public.publish_gift_with_entitlement(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.unpublish_gift(uuid, uuid) from public, anon, authenticated;
grant execute on function public.publish_gift_with_entitlement(uuid, uuid, text) to service_role;
grant execute on function public.unpublish_gift(uuid, uuid) to service_role;

-- ---------- pack workspaces: three independent constituent drafts under one pack ----------
create table public.pack_workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  pack_id text not null references public.products (id),
  name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index pack_workspaces_owner_idx on public.pack_workspaces (owner_id, updated_at desc);
create table public.pack_workspace_gifts (
  workspace_id uuid not null references public.pack_workspaces (id) on delete cascade,
  slot smallint not null check (slot between 1 and 3),
  gift_id uuid not null unique references public.gifts (id) on delete cascade,
  primary key (workspace_id, slot)
);
-- The gift must be the owner's and use the template the pack defines for that slot; the product must be a pack.
create or replace function public.assert_workspace_gift() returns trigger language plpgsql security definer set search_path = public as $$
declare w record; g record; want text;
begin
  select * into w from public.pack_workspaces where id = new.workspace_id;
  select * into g from public.gifts where id = new.gift_id;
  if w.owner_id is distinct from g.owner_id then raise exception 'gift belongs to another customer'; end if;
  if not exists (select 1 from public.products where id = w.pack_id and kind = 'pack') then raise exception 'workspace product is not a pack'; end if;
  select template_id into want from public.pack_members where pack_id = w.pack_id and position = new.slot;
  if want is distinct from g.template_id then raise exception 'slot % of this pack is for %, not %', new.slot, want, g.template_id; end if;
  return new;
end $$;
create trigger workspace_gift_valid before insert or update on public.pack_workspace_gifts for each row execute function public.assert_workspace_gift();
create trigger pack_workspaces_touch before update on public.pack_workspaces for each row execute function public.touch_updated_at();
alter table public.pack_workspaces enable row level security;
alter table public.pack_workspace_gifts enable row level security;
create policy workspaces_owner on public.pack_workspaces for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy workspace_gifts_owner on public.pack_workspace_gifts for all
  using (exists (select 1 from public.pack_workspaces w where w.id = workspace_id and w.owner_id = auth.uid()))
  with check (exists (select 1 from public.pack_workspaces w where w.id = workspace_id and w.owner_id = auth.uid()));

-- ---------- enquiries: abuse controls; outbox: safe concurrent worker ----------
alter table public.enquiries add column ip_hash text check (ip_hash is null or char_length(ip_hash) <= 64);   -- salted hash, never the raw address
alter table public.enquiries add column spam_suspected boolean not null default false;
create index enquiries_ip_idx on public.enquiries (ip_hash, created_at desc) where ip_hash is not null;

alter table public.notification_outbox add column locked_at timestamptz;
alter table public.notification_outbox add column locked_by text;
-- Claim due notifications for one worker. SKIP LOCKED means two workers never take the same row; a lock older than
-- five minutes is treated as a crashed worker and the row becomes claimable again. Retries back off exponentially.
create or replace function public.claim_due_notifications(p_limit integer, p_worker text) returns setof public.notification_outbox
  language plpgsql security definer set search_path = public as $$
begin
  return query
  with due as (
    select id from public.notification_outbox
    where status in ('pending','failed') and next_attempt_at <= now() and (locked_at is null or locked_at < now() - interval '5 minutes')
    order by next_attempt_at limit greatest(1, least(p_limit, 50)) for update skip locked)
  update public.notification_outbox o set locked_at = now(), locked_by = p_worker, attempts = o.attempts + 1
  from due where o.id = due.id returning o.*;
end $$;
create or replace function public.finish_notification(p_id uuid, p_http integer, p_error text) returns void
  language plpgsql security definer set search_path = public as $$
declare a smallint;
begin
  select attempts into a from public.notification_outbox where id = p_id for update;
  if p_http between 200 and 299 then
    update public.notification_outbox set status = 'sent', delivered_at = now(), last_http_status = p_http, last_error = null, locked_at = null, locked_by = null where id = p_id and status <> 'sent';
  elsif a >= 6 then
    update public.notification_outbox set status = 'abandoned', last_http_status = p_http, last_error = left(p_error, 300), locked_at = null, locked_by = null where id = p_id and status <> 'sent';
  else
    update public.notification_outbox set status = 'failed', last_http_status = p_http, last_error = left(p_error, 300), next_attempt_at = now() + (interval '1 minute' * power(2, a)), locked_at = null, locked_by = null where id = p_id and status <> 'sent';
  end if;
end $$;
revoke all on function public.claim_due_notifications(integer, text) from public, anon, authenticated;
revoke all on function public.finish_notification(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.claim_due_notifications(integer, text) to service_role;
grant execute on function public.finish_notification(uuid, integer, text) to service_role;

-- ---------- admin write paths (audited server actions use the service role; these policies cover direct admin sessions) ----------
create policy orders_support_read on public.orders for select using (public.has_role('support'));
create policy responses_admin_read on public.responses for select using (public.has_role('admin'));
create policy profiles_admin_read on public.profiles for select using (public.has_role('admin') or public.has_role('support'));
create policy roles_admin_read on public.user_roles for select using (public.has_role('admin'));
