-- 0007_media_library.sql  (incremental; run AFTER 0006. Do not re-run 0001-0006.)
-- V5.4: personal media library (images, video, audio) with ownership, quotas, reuse across gifts and published-media references.
--
-- Design decision: ONE new private bucket `media-library` for the reusable library, rather than extending `gift-media`.
--   * `gift-media` keeps its 5 MiB / image-only limit and every photo already uploaded there keeps working untouched (gift_media rows,
--     paths and policies are not modified).
--   * Supabase enforces file_size_limit per BUCKET, so video (25 MiB) cannot share a bucket with the 5 MiB image limit.
--   * Library objects live at  <owner_id>/<asset_id>[-<token>].<ext>  (one folder per customer, id-addressed, never user-supplied names).
-- Upload flow (enforced here, completed by the server route /api/media/[id]/verify):
--   1. customer inserts a media_assets row (status 'pending'; quota, rate and per-kind size limits are checked by trigger/constraints);
--   2. customer uploads the object (storage policy: only to a path that has their own pending/ready row);
--   3. the server reads the real object (size + magic bytes) and flips the row to 'ready'. Pending media can never be attached or served.
begin;

-- ---------- 1. private bucket ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media-library', 'media-library', false, 26214400,
  array['image/jpeg','image/png','image/webp','video/mp4','video/webm','audio/mpeg','audio/mp4','audio/x-m4a','audio/wav','audio/x-wav','audio/wave','audio/webm','audio/ogg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- ---------- 2. configurable limits ----------
create table if not exists public.media_settings (
  id boolean primary key default true check (id),                         -- exactly one row
  default_quota_bytes bigint not null default 209715200 check (default_quota_bytes > 0),   -- 200 MiB per account
  max_assets integer not null default 300 check (max_assets > 0),
  uploads_per_hour integer not null default 40 check (uploads_per_hour > 0),
  updated_at timestamptz not null default now()
);
insert into public.media_settings default values on conflict do nothing;
create table if not exists public.account_quotas (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  quota_bytes bigint not null check (quota_bytes >= 0),
  reason text not null check (char_length(reason) between 5 and 300),
  set_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- ---------- 3. media assets ----------
create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('image','video','audio')),
  source text not null default 'upload' check (source in ('upload','recording','capture')),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  mime text not null,
  bytes bigint not null check (bytes > 0),
  storage_path text not null unique,
  status text not null default 'pending' check (status in ('pending','ready')),
  duration_seconds numeric(8,2) check (duration_seconds is null or (duration_seconds >= 0 and duration_seconds <= 1800)),
  width integer check (width is null or width between 1 and 20000),
  height integer check (height is null or height between 1 and 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  verified_at timestamptz,
  constraint media_kind_mime check (
    (kind = 'image' and mime in ('image/jpeg','image/png','image/webp')) or
    (kind = 'video' and mime in ('video/mp4','video/webm')) or
    (kind = 'audio' and mime in ('audio/mpeg','audio/mp4','audio/x-m4a','audio/wav','audio/x-wav','audio/wave','audio/webm','audio/ogg'))),
  constraint media_kind_size check (
    (kind = 'image' and bytes <= 5242880) or (kind = 'video' and bytes <= 26214400) or (kind = 'audio' and bytes <= 10485760)),
  -- the path is <owner>/<this row's id>[-<8 hex>].<ext>: a customer cannot point a row at anybody else's object, or at an arbitrary one
  constraint media_path_owned check (storage_path ~ ('^' || owner_id::text || '/' || id::text || '(-[0-9a-f]{8})?\.[a-z0-9]{2,4}$'))
);
create index if not exists media_assets_owner_idx on public.media_assets (owner_id, created_at desc);
drop trigger if exists media_assets_touch on public.media_assets;
create trigger media_assets_touch before update on public.media_assets for each row execute function public.touch_updated_at();

-- Objects that no row points at any more. The server removes them (cron), so a failed client cleanup never leaks private files.
create table if not exists public.media_deletions (
  storage_path text primary key,
  bucket text not null default 'media-library',
  created_at timestamptz not null default now()
);
create or replace function public.queue_media_deletion() returns trigger language plpgsql security definer set search_path = public as $$
begin insert into public.media_deletions (storage_path, bucket) values (old.storage_path, 'media-library') on conflict do nothing; return old; end $$;
drop trigger if exists media_assets_deleted on public.media_assets;
create trigger media_assets_deleted after delete on public.media_assets for each row execute function public.queue_media_deletion();

-- ---------- 4. quota and rate limits ----------
create or replace function public.media_quota(p_owner uuid) returns bigint language sql stable security definer set search_path = public as $$
  select coalesce((select quota_bytes from public.account_quotas where owner_id = p_owner), (select default_quota_bytes from public.media_settings limit 1))
$$;
-- usage counts the library AND the photos stored directly inside gifts (gift_media), so the number shown to the customer is the whole truth
create or replace function public.media_used(p_owner uuid) returns bigint language sql stable security definer set search_path = public as $$
  select coalesce((select sum(bytes) from public.media_assets where owner_id = p_owner), 0) + coalesce((select sum(bytes) from public.gift_media where owner_id = p_owner), 0)
$$;
create or replace function public.enforce_media_limits() returns trigger language plpgsql security definer set search_path = public as $$
declare s record; recent int; total int;
begin
  select * into s from public.media_settings limit 1;
  select count(*) into recent from public.media_assets where owner_id = new.owner_id and created_at > now() - interval '1 hour';
  if recent >= s.uploads_per_hour then raise exception 'too many uploads: please wait a little before adding more media'; end if;
  select count(*) into total from public.media_assets where owner_id = new.owner_id;
  if total >= s.max_assets then raise exception 'media item limit reached (%): delete something you no longer need', s.max_assets; end if;
  if public.media_used(new.owner_id) + new.bytes > public.media_quota(new.owner_id) then raise exception 'storage quota exceeded: this file would take your account over its storage limit'; end if;
  return new;
end $$;
drop trigger if exists media_assets_limits on public.media_assets;
create trigger media_assets_limits before insert on public.media_assets for each row execute function public.enforce_media_limits();

-- ---------- 5. gift <-> asset association (kept in step with the gift's content by a trigger, so it cannot be forgotten) ----------
create table if not exists public.gift_assets (
  gift_id uuid not null references public.gifts (id) on delete cascade,
  asset_id uuid not null references public.media_assets (id) on delete no action,   -- NO ACTION: checked at statement end, so cascades (gift or account deletion) finish first
  owner_id uuid not null references auth.users (id) on delete cascade,
  primary key (gift_id, asset_id)
);
create index if not exists gift_assets_asset_idx on public.gift_assets (asset_id);
-- The media a PUBLISHED snapshot is allowed to serve. Written only by trigger when a snapshot is created, so what recipients can see is
-- exactly what the sender published, whatever the library or the draft looks like later.
create table if not exists public.gift_version_assets (
  version_id uuid not null references public.gift_versions (id) on delete cascade,
  gift_id uuid not null references public.gifts (id) on delete cascade,
  asset_id uuid not null references public.media_assets (id) on delete no action,
  owner_id uuid not null references auth.users (id) on delete cascade,
  primary key (version_id, asset_id)
);
create index if not exists gift_version_assets_asset_idx on public.gift_version_assets (asset_id);
create index if not exists gift_version_assets_gift_idx on public.gift_version_assets (gift_id);

-- asset ids referenced by a content document: content.media[].assetId / posterAssetId and content.photos[].assetId
create or replace function public.content_asset_ids(c jsonb) returns uuid[] language plpgsql immutable set search_path = public as $$
declare ids uuid[] := '{}'; el jsonb; arr jsonb; k text; f text; v text;
begin
  foreach k in array array['media','photos'] loop
    arr := c -> k;
    if arr is null or jsonb_typeof(arr) <> 'array' then continue; end if;
    for el in select * from jsonb_array_elements(arr) loop
      if jsonb_typeof(el) = 'object' then
        foreach f in array array['assetId','posterAssetId'] loop        -- a video may carry a poster image from the library
          if el ? f then
            v := el ->> f;
            if v is null or v !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'invalid media reference'; end if;
            ids := ids || v::uuid;
          end if;
        end loop;
      end if;
    end loop;
  end loop;
  return (select coalesce(array_agg(distinct x), '{}') from unnest(ids) x);
end $$;

create or replace function public.sync_gift_assets() returns trigger language plpgsql security definer set search_path = public as $$
declare ids uuid[]; bad int;
begin
  ids := public.content_asset_ids(new.content);
  if coalesce(array_length(ids, 1), 0) > 40 then raise exception 'too many media items on one gift'; end if;
  select count(*) into bad from unnest(ids) i where not exists (select 1 from public.media_assets a where a.id = i and a.owner_id = new.owner_id and a.status = 'ready');
  if bad > 0 then raise exception 'media is not available: it is missing, not yours, or not ready'; end if;
  delete from public.gift_assets where gift_id = new.id and not (asset_id = any (ids));
  insert into public.gift_assets (gift_id, asset_id, owner_id) select new.id, i, new.owner_id from unnest(ids) i on conflict do nothing;
  return new;
end $$;
drop trigger if exists gifts_sync_assets on public.gifts;
create trigger gifts_sync_assets after insert or update of content on public.gifts for each row execute function public.sync_gift_assets();

create or replace function public.record_version_assets() returns trigger language plpgsql security definer set search_path = public as $$
declare ids uuid[]; g record; bad int;
begin
  select * into g from public.gifts where id = new.gift_id;
  ids := public.content_asset_ids(new.content);
  select count(*) into bad from unnest(ids) i where not exists (select 1 from public.media_assets a where a.id = i and a.owner_id = g.owner_id and a.status = 'ready');
  if bad > 0 then raise exception 'media is not available: it is missing, not yours, or not ready'; end if;
  insert into public.gift_version_assets (version_id, gift_id, asset_id, owner_id) select new.id, new.gift_id, i, g.owner_id from unnest(ids) i;
  return new;
end $$;
drop trigger if exists gift_versions_assets on public.gift_versions;
create trigger gift_versions_assets after insert on public.gift_versions for each row execute function public.record_version_assets();

-- ---------- 6. customer operations ----------
-- Is this asset part of a gift that is published right now (and so served to recipients)?
create or replace function public.asset_in_live_gift(p_asset uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.gift_version_assets v join public.gifts g on g.published_version_id = v.version_id and g.status = 'published' where v.asset_id = p_asset)
$$;

create or replace function public.delete_media_asset(p_asset uuid) returns text language plpgsql security definer set search_path = public as $$
declare a record;
begin
  select * into a from public.media_assets where id = p_asset for update;
  if a.id is null or a.owner_id is distinct from auth.uid() then raise exception 'media not found'; end if;
  if exists (select 1 from public.gift_assets where asset_id = a.id) then raise exception 'this media is attached to a gift: remove it from the gift first'; end if;
  if public.asset_in_live_gift(a.id) then raise exception 'this media is part of a published gift: unpublish the gift first'; end if;
  delete from public.gift_version_assets where asset_id = a.id;          -- history of unpublished versions; never served
  delete from public.media_assets where id = a.id;                        -- the trigger queues the object for removal
  return a.storage_path;
end $$;

-- Replace the FILE behind an asset (same id, so gifts keep pointing at it). Refused while the asset is live in a published gift, because a
-- published snapshot is immutable. The row goes back to 'pending' until the new object is verified.
create or replace function public.replace_media_asset(p_asset uuid, p_path text, p_mime text, p_bytes bigint, p_duration numeric default null) returns void
  language plpgsql security definer set search_path = public as $$
declare a record; k text;
begin
  select * into a from public.media_assets where id = p_asset for update;
  if a.id is null or a.owner_id is distinct from auth.uid() then raise exception 'media not found'; end if;
  if public.asset_in_live_gift(a.id) then raise exception 'this media is part of a published gift: unpublish the gift first'; end if;
  k := case when p_mime in ('image/jpeg','image/png','image/webp') then 'image' when p_mime in ('video/mp4','video/webm') then 'video' else 'audio' end;
  if k <> a.kind then raise exception 'a replacement must be the same kind of media (%)', a.kind; end if;
  if public.media_used(a.owner_id) - a.bytes + p_bytes > public.media_quota(a.owner_id) then raise exception 'storage quota exceeded: this file would take your account over its storage limit'; end if;
  insert into public.media_deletions (storage_path, bucket) values (a.storage_path, 'media-library') on conflict do nothing;
  delete from public.gift_version_assets where asset_id = a.id;
  update public.media_assets set storage_path = p_path, mime = p_mime, bytes = p_bytes, duration_seconds = p_duration, status = 'pending', verified_at = null where id = a.id;
  -- a draft that uses it must not be publishable until the new file is verified: handled by the 'ready' check at publish
end $$;

create or replace function public.my_media_usage() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'used', public.media_used(auth.uid()), 'quota', public.media_quota(auth.uid()),
    'library_bytes', coalesce((select sum(bytes) from public.media_assets where owner_id = (select auth.uid())), 0),
    'gift_photo_bytes', coalesce((select sum(bytes) from public.gift_media where owner_id = (select auth.uid())), 0),
    'assets', (select count(*) from public.media_assets where owner_id = (select auth.uid())),
    'max_assets', (select max_assets from public.media_settings limit 1),
    'by_kind', coalesce((select jsonb_object_agg(kind, jsonb_build_object('count', c, 'bytes', b)) from (select kind, count(*) c, sum(bytes) b from public.media_assets where owner_id = (select auth.uid()) group by kind) s), '{}'::jsonb))
$$;

-- ---------- 7. administration: aggregate numbers only, never names, paths or content ----------
create or replace function public.admin_storage_overview(p_limit integer default 50) returns table (owner_id uuid, assets bigint, library_bytes bigint, gift_photo_bytes bigint, quota_bytes bigint)
  language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.has_role('admin') or public.has_role('support')) then raise exception 'not available'; end if;
  return query
    select u.id, (select count(*) from public.media_assets a where a.owner_id = u.id),
           coalesce((select sum(a.bytes) from public.media_assets a where a.owner_id = u.id), 0)::bigint,
           coalesce((select sum(m.bytes) from public.gift_media m where m.owner_id = u.id), 0)::bigint,
           public.media_quota(u.id)
    from auth.users u
    order by (coalesce((select sum(a.bytes) from public.media_assets a where a.owner_id = u.id), 0) + coalesce((select sum(m.bytes) from public.gift_media m where m.owner_id = u.id), 0)) desc
    limit least(greatest(p_limit, 1), 200);
end $$;
create or replace function public.admin_set_account_quota(p_owner uuid, p_bytes bigint, p_reason text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role('admin') then raise exception 'not available'; end if;
  if p_bytes is null or p_bytes < 0 or p_bytes > 5368709120 then raise exception 'quota must be between 0 and 5 GiB'; end if;
  insert into public.account_quotas (owner_id, quota_bytes, reason, set_by) values (p_owner, p_bytes, p_reason, auth.uid())
    on conflict (owner_id) do update set quota_bytes = excluded.quota_bytes, reason = excluded.reason, set_by = excluded.set_by, updated_at = now();
  insert into public.audit_logs (actor_id, action, entity, entity_id, meta) values (auth.uid(), 'media.quota_set', 'user', p_owner::text, jsonb_build_object('quota_bytes', p_bytes));
end $$;

-- ---------- 8. row-level security ----------
alter table public.media_settings enable row level security;
alter table public.account_quotas enable row level security;
alter table public.media_assets enable row level security;
alter table public.media_deletions enable row level security;
alter table public.gift_assets enable row level security;
alter table public.gift_version_assets enable row level security;
drop policy if exists media_assets_owner_read on public.media_assets;
create policy media_assets_owner_read on public.media_assets for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists media_assets_owner_insert on public.media_assets;
create policy media_assets_owner_insert on public.media_assets for insert to authenticated with check (owner_id = (select auth.uid()) and status = 'pending');
drop policy if exists media_assets_owner_rename on public.media_assets;
create policy media_assets_owner_rename on public.media_assets for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists gift_assets_owner_read on public.gift_assets;
create policy gift_assets_owner_read on public.gift_assets for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists gift_version_assets_owner_read on public.gift_version_assets;
create policy gift_version_assets_owner_read on public.gift_version_assets for select to authenticated using (owner_id = (select auth.uid()));
-- account_quotas / media_settings / media_deletions: no policy for customers = no access (server and SECURITY DEFINER functions only)

-- ---------- 9. explicit grants (hosted projects give new tables no privileges) ----------
grant select on public.media_assets, public.gift_assets, public.gift_version_assets to authenticated;
grant insert (id, owner_id, kind, source, name, mime, bytes, storage_path, duration_seconds, width, height) on public.media_assets to authenticated;
grant update (name) on public.media_assets to authenticated;               -- rename only; status/path/bytes change only through the server or the functions above
grant select, update, delete on public.media_assets to service_role;        -- the verify route flips status; the sweeper removes unverified rows
grant select on public.gift_assets, public.gift_version_assets to service_role;
grant select, insert, delete on public.media_deletions to service_role;      -- insert: account deletion queues legacy gift-media objects before the user row goes
grant select on public.media_settings, public.account_quotas to service_role;

revoke all on function public.media_quota(uuid), public.media_used(uuid), public.enforce_media_limits(), public.content_asset_ids(jsonb),
  public.sync_gift_assets(), public.record_version_assets(), public.queue_media_deletion(), public.asset_in_live_gift(uuid) from public, anon, authenticated;
grant execute on function public.media_quota(uuid), public.media_used(uuid) to service_role;
revoke all on function public.delete_media_asset(uuid), public.replace_media_asset(uuid, text, text, bigint, numeric), public.my_media_usage(),
  public.admin_storage_overview(integer), public.admin_set_account_quota(uuid, bigint, text) from public, anon;
grant execute on function public.delete_media_asset(uuid), public.replace_media_asset(uuid, text, text, bigint, numeric), public.my_media_usage(),
  public.admin_storage_overview(integer), public.admin_set_account_quota(uuid, bigint, text) to authenticated;

-- ---------- 10. storage policies for the library bucket ----------
-- read: own folder. insert: only to a path that already has the caller's own pending/ready row (so quota and type were checked first).
-- no UPDATE policy (no overwrite). delete: own folder, but only objects that no row points at (real deletion goes through delete_media_asset).
drop policy if exists media_library_read on storage.objects;
create policy media_library_read on storage.objects for select to authenticated
  using (bucket_id = 'media-library' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists media_library_insert on storage.objects;
create policy media_library_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'media-library' and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.media_assets a where a.storage_path = storage.objects.name and a.owner_id = (select auth.uid())));
drop policy if exists media_library_delete on storage.objects;
create policy media_library_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media-library' and (storage.foldername(name))[1] = (select auth.uid())::text
    and not exists (select 1 from public.media_assets a where a.storage_path = storage.objects.name));

commit;
