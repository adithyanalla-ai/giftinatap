-- 0005_explicit_grants.sql
-- Hosted Supabase gives tables created by migrations NO privileges for anon, authenticated or service_role
-- (confirmed by the live role-privilege diagnostic: 24 role/table combinations x 4 privileges, all false).
-- RLS policies only filter rows a role is already allowed to touch, so every grant must be explicit.
-- This migration states the complete, least-privilege grant set. It is idempotent: it first removes every
-- table/sequence privilege held by the three API roles in schema public, then grants exactly what is listed.
-- RLS policies, triggers and the SECURITY DEFINER functions from 0001-0004 are not changed.
--
-- Principles
--   anon           catalogue read only (templates, products, pack_members). Nothing private.
--   authenticated  own rows only (RLS), only the tables and columns the app needs. No write access to orders,
--                  entitlements, responses, snapshots, roles, audit or outbox. Admin screens read through the
--                  existing has_role() policies; admin catalogue edits are allowed only by the admin policies.
--   service_role   BYPASSRLS, but still needs grants. Read access for server-side recipient resolution, support and
--                  admin views; INSERT only for RSVP responses, enquiries, outbox and audit. Publishing,
--                  entitlement, unpublish and outbox state changes happen only inside the SECURITY DEFINER
--                  functions, so service_role holds no UPDATE/DELETE on gifts, snapshots, orders or entitlements.
--                  Payment-table writes (orders, order_items, payment_events) are deliberately NOT granted:
--                  Razorpay is deferred; the migration that ships it adds exactly the writes it needs.
begin;

grant usage on schema public to anon, authenticated, service_role;

-- 1. clean slate (does not touch RLS, ownership, or storage.* objects)
revoke all on all tables    in schema public from anon, authenticated, service_role;
revoke all on all sequences in schema public from anon, authenticated, service_role;

-- future tables created by migrations get nothing automatically
alter default privileges in schema public revoke all on tables    from anon, authenticated, service_role;
alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role;

-- 2. anon: public catalogue
grant select on public.templates, public.products, public.pack_members to anon;

-- 3. authenticated
-- 3a read (every row still filtered by RLS: own rows, or has_role() for admin/support)
grant select on
  public.profiles, public.user_roles,
  public.gifts, public.gift_media, public.gift_versions, public.responses,
  public.orders, public.order_items, public.entitlements,
  public.pack_workspaces, public.pack_workspace_gifts,
  public.templates, public.products, public.pack_members,
  public.enquiries, public.notification_outbox, public.audit_logs
  to authenticated;
-- (enquiries, notification_outbox, audit_logs: SELECT is there for the admin policies; customers match no row.)
-- (payment_events: no policy exists and no grant is given; it is server-only.)

-- 3b customer writes
grant update (display_name) on public.profiles to authenticated;            -- profile row is created by the signup trigger
grant delete on public.gifts to authenticated;                              -- gifts_owner_delete
grant insert (owner_id, template_id, name, content, expires_at, client_draft_id, status, slug) on public.gifts to authenticated;
grant update (name, content, expires_at, status) on public.gifts to authenticated;  -- never slug, entitlement or published_* columns
grant insert, update, delete on public.gift_media to authenticated;         -- path ownership enforced by gift_media_path_owned + policy
grant insert, update, delete on public.pack_workspaces, public.pack_workspace_gifts to authenticated;
-- admin catalogue edits: privilege alone grants nothing; the *_admin policies require has_role('admin')
grant insert, update, delete on public.templates, public.products, public.pack_members to authenticated;

-- 4. service_role (server only; never exposed to a browser)
grant select on
  public.profiles, public.user_roles,
  public.gifts, public.gift_media, public.gift_versions, public.responses,
  public.orders, public.order_items, public.entitlements, public.payment_events,
  public.templates, public.products, public.pack_members,
  public.enquiries, public.notification_outbox, public.audit_logs
  to service_role;
grant insert on public.responses, public.enquiries, public.notification_outbox, public.audit_logs to service_role;

-- 5. functions: explicit and unchanged in intent (re-asserted so a new project cannot drift)
revoke all on function public.has_role(app_role) from public, anon;
grant execute on function public.has_role(app_role) to authenticated, service_role;
revoke all on function public.create_entitlements_for_order(uuid)                from public, anon, authenticated;
revoke all on function public.publish_gift_with_entitlement(uuid, uuid, text)    from public, anon, authenticated;
revoke all on function public.unpublish_gift(uuid, uuid)                         from public, anon, authenticated;
revoke all on function public.claim_due_notifications(integer, text)             from public, anon, authenticated;
revoke all on function public.finish_notification(uuid, integer, text)           from public, anon, authenticated;
revoke all on function public.grant_test_entitlement(uuid, text, uuid, text)     from public, anon, authenticated;
grant execute on function public.create_entitlements_for_order(uuid)             to service_role;
grant execute on function public.publish_gift_with_entitlement(uuid, uuid, text) to service_role;
grant execute on function public.unpublish_gift(uuid, uuid)                      to service_role;
grant execute on function public.claim_due_notifications(integer, text)          to service_role;
grant execute on function public.finish_notification(uuid, integer, text)        to service_role;
grant execute on function public.grant_test_entitlement(uuid, text, uuid, text)  to service_role;

commit;
