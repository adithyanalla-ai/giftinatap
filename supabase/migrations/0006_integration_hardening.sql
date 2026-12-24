-- 0006_integration_hardening.sql  (incremental; run after 0005, do not re-run 0001-0005)
-- Findings from the V5.3 application-integration audit:
--  1. gifts.slug was still INSERTable by customers (0004/0005 column grant). The INSERT policy already forced slug IS NULL, so a forged
--     slug was refused, but a customer should not hold the privilege at all. Publishing sets slug only inside publish_gift_with_entitlement.
--  2. service_role held SELECT on payment_events with no reader. Nothing in the application reads it before Razorpay exists, so least
--     privilege removes it; the Razorpay migration will grant exactly the access it needs (INSERT for the webhook, SELECT for idempotency).
--  3. RSVP duplicate protection needs a database-enforced key: responses.dedupe_key + a partial unique index (one RSVP per guest key per gift).
begin;

-- 1. customers can insert drafts without being able to name a slug (REVOKE at table level also removes the column grants, then re-grant)
revoke insert on public.gifts from authenticated;
grant insert (owner_id, template_id, name, content, expires_at, client_draft_id, status) on public.gifts to authenticated;

-- 2. payment_events: no API role needs it yet
revoke all on public.payment_events from service_role;

-- 3. RSVP duplicate protection
alter table public.responses add column if not exists dedupe_key text check (dedupe_key is null or char_length(dedupe_key) between 8 and 64);
create unique index if not exists responses_dedupe_uidx on public.responses (gift_id, kind, dedupe_key) where dedupe_key is not null;

commit;
