-- GiftInATap 0004: security and performance hardening found by the pre-execution audit of 0001-0003.
-- Apply AFTER 0003, on the dedicated GiftInATap project only. Contains no data changes.
-- Everything here is re-runnable (drop-if-exists / create-if-not-exists / guarded blocks).

-- ---------- 0. account deletion vs the append-only audit log ----------
-- audit_logs.actor_id is ON DELETE SET NULL, but 0003's trigger blocked every UPDATE, so deleting any user who had an audit
-- entry failed. Allow exactly that foreign-key action (actor cleared, nothing else changed); everything else stays blocked.
create or replace function public.audit_immutable() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.actor_id is null and old.actor_id is not null
     and new.id = old.id and new.action = old.action and new.entity = old.entity
     and new.entity_id is not distinct from old.entity_id and new.meta = old.meta and new.created_at = old.created_at then
    return new;
  end if;
  raise exception 'audit_logs is append-only';
end $$;

-- ---------- 1. fixed search_path on every function that did not set one ----------
alter function public.touch_updated_at() set search_path = '';
alter function public.audit_immutable() set search_path = '';
alter function public.assert_pack_valid() set search_path = public;   -- reads public tables by unqualified name

-- ---------- 2. trigger-only functions must not be callable as RPC ----------
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.assert_workspace_gift() from public, anon, authenticated;
revoke all on function public.assert_pack_valid() from public, anon, authenticated;
revoke all on function public.touch_updated_at() from public, anon, authenticated;
revoke all on function public.audit_immutable() from public, anon, authenticated;

-- ---------- 3. anonymous role: read-only catalogue, nothing else ----------
-- Supabase grants anon/authenticated ALL on new public tables by default and relies on RLS. Remove what is never needed,
-- so a future policy mistake cannot expose a table.
revoke all on all tables in schema public from anon;
grant select on public.templates, public.products, public.pack_members to anon;
revoke all on all sequences in schema public from anon;

-- Admin policies on catalogue tables previously applied to anon too (and therefore called has_role() as anon).
drop policy if exists templates_admin on public.templates;
drop policy if exists products_admin on public.products;
drop policy if exists pack_members_admin on public.pack_members;
create policy templates_admin on public.templates for all to authenticated using (public.has_role('admin')) with check (public.has_role('admin'));
create policy products_admin on public.products for all to authenticated using (public.has_role('admin')) with check (public.has_role('admin'));
create policy pack_members_admin on public.pack_members for all to authenticated using (public.has_role('admin')) with check (public.has_role('admin'));
revoke all on function public.has_role(app_role) from public, anon;
grant execute on function public.has_role(app_role) to authenticated, service_role;

-- ---------- 4. signed-in role: only what the app lets a customer do ----------
-- Server-only tables: customers may read their own rows through RLS (select) but never write.
revoke insert, update, delete, truncate, references, trigger on public.user_roles, public.orders, public.payment_events, public.order_items,
  public.entitlements, public.enquiries, public.notification_outbox, public.responses, public.gift_versions, public.audit_logs from authenticated;
revoke all on public.payment_events, public.enquiries, public.notification_outbox, public.audit_logs from authenticated;
grant select on public.audit_logs to authenticated;            -- admin-only by RLS policy audit_admin_read
grant select on public.enquiries, public.notification_outbox to authenticated;   -- support/admin only by RLS
revoke truncate, references, trigger on all tables in schema public from authenticated;

-- Owners may insert a draft with content columns only: entitlement_id, published_at and published_version_id stay server-written.
revoke insert on public.gifts from authenticated;
grant insert (owner_id, template_id, name, content, expires_at, client_draft_id, status, slug) on public.gifts to authenticated;

-- An archived gift could not be restored by its owner (the update policy only matched draft/unpublished rows).
drop policy if exists gifts_owner_update on public.gifts;
create policy gifts_owner_update on public.gifts for update to authenticated
  using (owner_id = auth.uid() and status in ('draft','unpublished','archived'))
  with check (owner_id = auth.uid() and status in ('draft','unpublished','archived'));
-- slug is protected by the column-level UPDATE grant from 0003 (owners cannot update it), so the old self-referencing
-- subquery is unnecessary; removing it also avoids recursive-policy errors when policies are re-parsed.

-- The storage policy applied to every role; scope it to signed-in customers.
drop policy if exists gift_media_owner_rw on storage.objects;
create policy gift_media_owner_rw on storage.objects for all to authenticated
  using (bucket_id = 'gift-media' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'gift-media' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- 4b. a media row can only point at the owner's own folder ----------
-- The server mints signed URLs from storage_path. Without this, a customer could write another customer's object path
-- into their own gift_media row and receive a signed URL for it. Path convention: <owner_id>/<gift_id>/<slot_id>.<ext>
alter table public.gift_media drop constraint if exists gift_media_path_owned;
alter table public.gift_media add constraint gift_media_path_owned
  check (storage_path like (owner_id::text || '/' || gift_id::text || '/%') and storage_path !~ '\.\.');

-- ---------- 5. indexes for foreign keys (performance advisor) ----------
create index if not exists gifts_template_idx on public.gifts (template_id);
create index if not exists gifts_published_version_idx on public.gifts (published_version_id) where published_version_id is not null;
create index if not exists gift_media_owner_idx on public.gift_media (owner_id);
create index if not exists orders_gift_idx on public.orders (gift_id) where gift_id is not null;
create index if not exists orders_product_idx on public.orders (product_id) where product_id is not null;
create index if not exists payment_events_order_idx on public.payment_events (order_id);
create index if not exists entitlements_order_idx on public.entitlements (order_id);
create index if not exists entitlements_template_idx on public.entitlements (template_id);
create index if not exists entitlements_pack_idx on public.entitlements (pack_id) where pack_id is not null;
create index if not exists order_items_product_idx on public.order_items (product_id);
create index if not exists products_template_idx on public.products (template_id) where template_id is not null;
create index if not exists pack_members_template_idx on public.pack_members (template_id);
create index if not exists pack_workspaces_pack_idx on public.pack_workspaces (pack_id);
create index if not exists enquiries_product_idx on public.enquiries (product_id) where product_id is not null;
create index if not exists audit_logs_actor_idx on public.audit_logs (actor_id) where actor_id is not null;
create index if not exists gift_versions_template_idx on public.gift_versions (template_id);

-- ---------- 6. RLS performance: evaluate auth.uid() once per statement, not once per row ----------
do $$
declare p record; q text; w text;
begin
  for p in select schemaname, tablename, policyname, qual, with_check from pg_policies
           where schemaname in ('public', 'storage') and (qual like '%auth.uid()%' or with_check like '%auth.uid()%') loop
    q := p.qual; w := p.with_check;
    if q is not null and q !~* 'select auth\.uid\(\)' then q := replace(q, 'auth.uid()', '(select auth.uid())'); end if;
    if w is not null and w !~* 'select auth\.uid\(\)' then w := replace(w, 'auth.uid()', '(select auth.uid())'); end if;
    if q is distinct from p.qual or w is distinct from p.with_check then
      execute format('alter policy %I on %I.%I %s %s', p.policyname, p.schemaname, p.tablename,
        case when q is not null then 'using (' || q || ')' else '' end,
        case when w is not null then 'with check (' || w || ')' else '' end);
    end if;
  end loop;
end $$;

-- ---------- 7. extension schema ----------
-- pgcrypto is not required (gen_random_uuid() is built in), but 0001 created it. Hosted Supabase prefers extensions in `extensions`.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'extensions')
     and exists (select 1 from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = 'pgcrypto' and n.nspname = 'public') then
    alter extension pgcrypto set schema extensions;
  end if;
end $$;

-- ---------- 8. restricted, audited test entitlements (no simulated payments) ----------
-- Verifying publishing end to end needs an entitlement, and a real one only exists after a real payment (Razorpay is deferred).
-- Marking a fake order "paid" would simulate a payment. Instead the owner may grant a clearly separate WAIVED entitlement:
--   * callable only by the service role / SQL Editor (never by customers), never from the app UI;
--   * needs a written reason, is capped at 3 per account, and is written to the append-only audit log;
--   * its order has payment_status 'waived' and amount 0, so it can never be mistaken for revenue or a payment.
alter type payment_status add value if not exists 'waived';

create or replace function public.grant_test_entitlement(p_owner uuid, p_template text, p_actor uuid, p_reason text) returns uuid
  language plpgsql security definer set search_path = public as $$
declare o uuid; it uuid; e uuid; price integer; n integer;
begin
  if p_reason is null or char_length(btrim(p_reason)) < 8 then raise exception 'a reason of at least 8 characters is required'; end if;
  if not exists (select 1 from auth.users where id = p_owner) then raise exception 'owner not found'; end if;
  select price_paise into price from public.products where id = p_template and kind = 'gift';
  if price is null then raise exception 'unknown experience %', p_template; end if;
  select count(*) into n from public.orders od where od.owner_id = p_owner and od.payment_status::text = 'waived';
  if n >= 3 then raise exception 'test entitlement limit (3) reached for this account'; end if;
  insert into public.orders (owner_id, amount_paise, idempotency_key, payment_status, product_id)
    values (p_owner, 0, 'test-grant-' || gen_random_uuid(), 'waived', p_template) returning id into o;
  insert into public.order_items (order_id, product_id, unit_price_paise) values (o, p_template, price) returning id into it;
  insert into public.entitlements (owner_id, order_id, order_item_id, template_id, slot) values (p_owner, o, it, p_template, 1) returning id into e;
  insert into public.audit_logs (actor_id, action, entity, entity_id, meta)
    values (p_actor, 'entitlement.test_grant', 'entitlement', e::text, jsonb_build_object('owner', p_owner, 'template', p_template, 'reason', left(p_reason, 200)));
  return e;
end $$;
revoke all on function public.grant_test_entitlement(uuid, text, uuid, text) from public, anon, authenticated;
grant execute on function public.grant_test_entitlement(uuid, text, uuid, text) to service_role;
