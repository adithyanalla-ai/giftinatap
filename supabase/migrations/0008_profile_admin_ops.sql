-- Tap For Surprise 0008 (V5.8): customer full name, idempotent pack-workspace import, paged administrator reads.
-- ADDITIVE ONLY. NOT applied to any project by the application or by CI. The owner applies it manually (docs/v5.8-customer-cloud-admin-operations.md).
-- Verified locally against an in-process Postgres by tests/db/v58.local.mjs. Rollback guidance is at the end of this file.

-- ---------- 1. customer profile ----------
-- Only what has a defined purpose: a full name (used on receipts and when support contacts the customer). No phone, no language, nothing speculative.
alter table public.profiles add column if not exists full_name text check (full_name is null or char_length(full_name) between 1 and 80);
-- The customer may edit these two columns of their own row (profiles_self RLS still limits the row). Nothing else, never a role.
grant update (full_name) on public.profiles to authenticated;

-- ---------- 2. idempotent pack-workspace creation ----------
-- Gifts already carry client_draft_id (0003). Workspaces get the same: creating the same local pack twice returns the existing row.
alter table public.pack_workspaces add column if not exists client_pack_id text check (client_pack_id is null or char_length(client_pack_id) between 8 and 64);
create unique index if not exists pack_workspaces_client_uidx on public.pack_workspaces (owner_id, client_pack_id) where client_pack_id is not null;

-- ---------- 3. administrator reads: paged, filtered on the server, personal data minimised ----------
-- Both functions are SECURITY DEFINER because they read auth.users, so each repeats the role check itself and is granted to no one else.
create or replace function public.admin_mask_email(p_email text) returns text language sql immutable set search_path = '' as $$
  select case when p_email is null or position('@' in p_email) < 2 then null
              else left(p_email, 1) || repeat('*', greatest(least(position('@' in p_email) - 2, 6), 1)) || substr(p_email, position('@' in p_email)) end
$$;

create or replace function public.admin_customers_page(p_search text default null, p_limit integer default 25, p_offset integer default 0)
  returns table (id uuid, display_name text, email_masked text, email_confirmed boolean, created_at timestamptz, roles text[], gifts bigint, pack_workspaces bigint, total bigint)
  language plpgsql stable security definer set search_path = public as $$
declare s text := nullif(btrim(coalesce(p_search, '')), '');
begin
  if not (public.has_role('admin') or public.has_role('support')) then raise exception 'not available'; end if;
  if s is not null then s := replace(replace(replace(left(s, 80), '\', '\\'), '%', '\%'), '_', '\_'); end if;
  return query
    with f as (
      select u.id, p.display_name, u.email, (u.email_confirmed_at is not null) as confirmed, u.created_at
      from auth.users u left join public.profiles p on p.id = u.id
      where s is null or u.email ilike s || '%' or p.display_name ilike '%' || s || '%' or u.id::text like s || '%'
    )
    select f.id, f.display_name, public.admin_mask_email(f.email), f.confirmed, f.created_at,
           coalesce((select array_agg(r.role::text order by r.role::text) from public.user_roles r where r.user_id = f.id), '{}'::text[]),
           (select count(*) from public.gifts g where g.owner_id = f.id),
           (select count(*) from public.pack_workspaces w where w.owner_id = f.id),
           (select count(*) from f)
    from f order by f.created_at desc nulls last, f.id
    limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end $$;

-- Counts only. Every figure is computed in the database; nothing is downloaded and summed in a browser.
create or replace function public.admin_overview_counts() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.has_role('admin') or public.has_role('support')) then raise exception 'not available'; end if;
  return jsonb_build_object(
    'customers', (select count(*) from auth.users),
    'verified', (select count(*) from auth.users where email_confirmed_at is not null),
    'unverified', (select count(*) from auth.users where email_confirmed_at is null),
    'gifts_draft', (select count(*) from public.gifts where status = 'draft'),
    'gifts_archived', (select count(*) from public.gifts where status = 'archived'),
    'gifts_published', (select count(*) from public.gifts where status = 'published'),
    'gifts_unpublished', (select count(*) from public.gifts where status = 'unpublished'),
    'pack_workspaces', (select count(*) from public.pack_workspaces),
    'media_assets', (select count(*) from public.media_assets),
    'media_bytes', coalesce((select sum(bytes) from public.media_assets), 0),
    'orders', (select count(*) from public.orders),
    'orders_waived', (select count(*) from public.orders where payment_status::text = 'waived'),
    'entitlements', (select count(*) from public.entitlements),
    'enquiries_7d', (select count(*) from public.enquiries where created_at >= now() - interval '7 days'),
    'outbox_waiting', (select count(*) from public.notification_outbox where status::text in ('pending', 'failed')));
end $$;

revoke all on function public.admin_mask_email(text) from public, anon, authenticated;
revoke all on function public.admin_customers_page(text, integer, integer) from public, anon, authenticated;
revoke all on function public.admin_overview_counts() from public, anon, authenticated;
grant execute on function public.admin_customers_page(text, integer, integer) to authenticated;   -- body refuses anyone without admin/support
grant execute on function public.admin_overview_counts() to authenticated;
grant execute on function public.admin_mask_email(text) to authenticated;

-- ---------- verification SQL (run as the project owner after applying; read-only) ----------
--   select column_name from information_schema.columns where table_name = 'profiles' and column_name = 'full_name';   -- 1 row
--   select indexname from pg_indexes where indexname = 'pack_workspaces_client_uidx';                                                          -- 1 row
--   select proname from pg_proc where proname in ('admin_customers_page', 'admin_overview_counts');                                             -- 2 rows
-- ---------- rollback / recovery (only if ever needed; no customer data is lost because the columns are optional) ----------
--   drop function if exists public.admin_overview_counts(); drop function if exists public.admin_customers_page(text, integer, integer); drop function if exists public.admin_mask_email(text);
--   drop index if exists public.pack_workspaces_client_uidx; alter table public.pack_workspaces drop column if exists client_pack_id;
--   revoke update (full_name) on public.profiles from authenticated; alter table public.profiles drop column if exists full_name;
