-- 0013: V6.0.1 music and audio removal (additive, backwards compatible, NON-destructive).
--
-- What it does
--   1. The private media bucket stops accepting audio MIME types for NEW objects.
--   2. media_assets can no longer receive a NEW audio row (insert, or an update that changes kind/mime). Existing audio rows and
--      objects are left exactly as they are: nothing is deleted. The owner can still rename or delete them.
--   3. gifts.content is cleaned on every write: the deprecated `musicUrl` field is removed and audio attachments are dropped from
--      `media`. This covers direct API/PostgREST writes as well as the app.
-- What it does NOT do
--   * It does not rewrite existing drafts or published snapshots (gift_versions are immutable). Old fields are ignored at read time by the
--     application (src/lib/media/policy.ts) and are removed from a draft the next time it is saved or published.
--   * It does not delete customer media, storage objects, orders, entitlements or payments. It does not touch migrations 0001-0012.
--
-- Idempotent: safe to run twice (the RLS test suite re-runs every migration).
begin;

-- ---------- 1. bucket: no new audio objects ----------
update storage.buckets
   set allowed_mime_types = array['image/jpeg','image/png','image/webp','video/mp4','video/webm']
 where id = 'media-library';

-- ---------- 2. no new audio rows ----------
create or replace function public.media_refuse_audio() returns trigger language plpgsql set search_path = public as $$
begin
  if new.kind = 'audio' or new.mime like 'audio/%' then
    raise exception 'audio files are not accepted' using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke all on function public.media_refuse_audio() from public, anon, authenticated;   -- trigger functions need no caller EXECUTE right
drop trigger if exists media_assets_refuse_audio on public.media_assets;
create trigger media_assets_refuse_audio before insert or update of kind, mime on public.media_assets
  for each row execute function public.media_refuse_audio();

-- ---------- 3. gifts.content: no music field, no audio attachments ----------
create or replace function public.strip_gift_audio(c jsonb) returns jsonb language plpgsql immutable set search_path = public as $$
declare r jsonb := c; kept jsonb;
begin
  if r is null or jsonb_typeof(r) <> 'object' then return r; end if;
  r := r - 'musicUrl';
  if jsonb_typeof(r -> 'media') = 'array' then
    select coalesce(jsonb_agg(m), '[]'::jsonb) into kept from jsonb_array_elements(r -> 'media') m where m ->> 'kind' = 'video';
    if jsonb_array_length(kept) = 0 then r := r - 'media'; else r := jsonb_set(r, '{media}', kept); end if;
  end if;
  return r;
end $$;
revoke all on function public.strip_gift_audio(jsonb) from public, anon, authenticated;
grant execute on function public.strip_gift_audio(jsonb) to service_role;

create or replace function public.gifts_strip_audio() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.content := public.strip_gift_audio(new.content);
  return new;
end $$;
revoke all on function public.gifts_strip_audio() from public, anon, authenticated;
drop trigger if exists gifts_strip_audio on public.gifts;
create trigger gifts_strip_audio before insert or update of content on public.gifts
  for each row execute function public.gifts_strip_audio();

-- ---------- 4. derived links only: drafts no longer pin legacy audio ----------
-- gift_assets is a derived index (kept in step with gifts.content by a trigger), not customer content. Dropping the links to audio lets the
-- owner delete an old audio file from My Media without first re-saving every draft that once used it. Draft content and the immutable
-- published-version links (gift_version_assets) are not touched, so a published gift still blocks deletion until it is unpublished.
delete from public.gift_assets ga using public.media_assets m where ga.asset_id = m.id and m.kind = 'audio';

commit;

-- =====================================================================================================================
-- VERIFICATION (read-only; run after applying)
--   select allowed_mime_types from storage.buckets where id = 'media-library';          -- five image/video types only
--   select tgname from pg_trigger where tgname in ('media_assets_refuse_audio','gifts_strip_audio') and not tgisinternal;   -- 2 rows
--   select count(*) from public.media_assets where kind = 'audio';                       -- legacy audio still present (NOT deleted)
--   select count(*) from public.gifts where content ? 'musicUrl';                        -- legacy drafts; ignored, cleaned on next save
--
-- ROLLBACK (only if V6.0.1 is reverted; nothing customer-owned was changed, so there is no data to restore)
--   drop trigger if exists gifts_strip_audio on public.gifts;
--   drop function if exists public.gifts_strip_audio();
--   drop function if exists public.strip_gift_audio(jsonb);
--   drop trigger if exists media_assets_refuse_audio on public.media_assets;
--   drop function if exists public.media_refuse_audio();
--   update storage.buckets set allowed_mime_types = array['image/jpeg','image/png','image/webp','video/mp4','video/webm','audio/mpeg','audio/mp4','audio/x-m4a','audio/wav','audio/x-wav','audio/wave','audio/webm','audio/ogg'] where id = 'media-library';
-- =====================================================================================================================
