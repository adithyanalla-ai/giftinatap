-- GiftInATap / Tap For Surprise 0012: Razorpay payments, idempotent fulfilment, refunds, webhook events.
-- ADDITIVE. Migrations 0001-0011 are not modified. NOT applied to any project by this repository: the owner applies it.
-- Apply order: (1) apply 0012, (2) deploy the V6.0 app, (3) payments stay OFF until NEXT_PUBLIC_PAYMENTS_ENABLED=true.
-- The OLD app keeps working after 0012 (it never touches the new objects). The NEW app refuses to take payments if 0012 is missing.
--
-- Design: the application server (service_role) never writes the payment tables directly. Every change goes through a
-- SECURITY DEFINER function with a fixed search_path that is executable by service_role only. Customers can READ their own
-- order and payment rows (RLS); they can never write any of them. Money is integer paise, currency INR only.

-- ---------- 1. orders: separate payment, provider-order, fulfilment and refund states ----------
alter table public.orders
  add column if not exists is_test boolean not null default false,
  add column if not exists provider_order_state text not null default 'none',
  add column if not exists fulfilment_state text not null default 'none',
  add column if not exists refund_state text not null default 'none',
  add column if not exists review_reason text,
  add column if not exists paid_at timestamptz,
  add column if not exists fulfilled_at timestamptz,
  add column if not exists provider_attempts smallint not null default 0,
  add column if not exists last_payment_failure text;
alter table public.orders drop constraint if exists orders_provider_order_state_check;
alter table public.orders add constraint orders_provider_order_state_check check (provider_order_state in ('none','creating','created','ambiguous','failed'));
alter table public.orders drop constraint if exists orders_fulfilment_state_check;
alter table public.orders add constraint orders_fulfilment_state_check check (fulfilment_state in ('none','pending','fulfilled','review'));
alter table public.orders drop constraint if exists orders_refund_state_check;
alter table public.orders add constraint orders_refund_state_check check (refund_state in ('none','pending','partial','refunded','failed'));

-- At most ONE open (unpaid, provider order not failed) order per customer per product: a double click or a second tab reuses it.
create unique index if not exists orders_one_open_per_product on public.orders (owner_id, product_id)
  where payment_status = 'pending' and provider_order_state in ('creating','created','ambiguous') and product_id is not null;
create index if not exists orders_review_idx on public.orders (created_at desc) where fulfilment_state = 'review' or provider_order_state = 'ambiguous';

-- ---------- 2. payments (one row per Razorpay payment id) ----------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  razorpay_payment_id text not null unique,
  razorpay_order_id text not null,
  status text not null check (status in ('created','authorized','captured','failed','refunded')),
  amount_paise integer not null check (amount_paise >= 0),
  currency text not null default 'INR' check (currency = 'INR'),
  captured boolean not null default false,
  amount_refunded_paise integer not null default 0 check (amount_refunded_paise >= 0),
  method text check (char_length(method) <= 30),
  failure_code text check (char_length(failure_code) <= 80),
  failure_reason text check (char_length(failure_reason) <= 200),
  is_test boolean not null default false,
  verified_via text check (verified_via in ('checkout','webhook','reconcile')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payments_refund_le_amount check (amount_refunded_paise <= amount_paise)
);  -- (create table if not exists keeps this migration re-runnable)
create index if not exists payments_order_idx on public.payments (order_id);

-- ---------- 3. refunds ----------
create table if not exists public.refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  payment_id uuid not null references public.payments (id) on delete restrict,
  razorpay_refund_id text unique,
  request_key text not null unique,
  amount_paise integer not null check (amount_paise > 0),
  status text not null check (status in ('requested','pending','processed','failed')),
  reason text not null check (char_length(btrim(reason)) >= 8 and char_length(reason) <= 300),
  requested_by uuid references auth.users (id) on delete set null,
  failure text check (char_length(failure) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists refunds_order_idx on public.refunds (order_id);

-- ---------- 4. webhook events (table exists since 0001; extended, never rewritten) ----------
alter table public.payment_events
  add column if not exists payment_id text,
  add column if not exists status text not null default 'processed',
  add column if not exists attempts smallint not null default 0,
  add column if not exists error text,
  add column if not exists processed_at timestamptz,
  add column if not exists summary jsonb not null default '{}'::jsonb;
alter table public.payment_events drop constraint if exists payment_events_status_check;
alter table public.payment_events add constraint payment_events_status_check check (status in ('received','processed','ignored','failed'));
alter table public.payment_events drop constraint if exists payment_events_summary_size;
alter table public.payment_events add constraint payment_events_summary_size check (pg_column_size(summary) < 4096);
create index if not exists payment_events_status_idx on public.payment_events (status, received_at desc);

-- ---------- 5. e-mail templates for purchases and refunds ----------
alter table public.email_outbox drop constraint if exists email_outbox_template_check;
alter table public.email_outbox add constraint email_outbox_template_check check (template in
  ('welcome','gift_published','gift_unpublished','gift_republished','rsvp_received','support_ack','operational','purchase_receipt','refund_update'));

-- ---------- 6. RLS and grants: customers and administrators READ; nobody but the definer functions WRITES ----------
alter table public.payments enable row level security;
alter table public.refunds enable row level security;
drop policy if exists payments_owner_read on public.payments;
create policy payments_owner_read on public.payments for select using (exists (select 1 from public.orders o where o.id = order_id and o.owner_id = (select auth.uid())) or public.has_role('admin'));
drop policy if exists refunds_owner_read on public.refunds;
create policy refunds_owner_read on public.refunds for select using (exists (select 1 from public.orders o where o.id = order_id and o.owner_id = (select auth.uid())) or public.has_role('admin'));
drop policy if exists payment_events_admin_read on public.payment_events;
create policy payment_events_admin_read on public.payment_events for select using (public.has_role('admin'));
revoke all on public.payments, public.refunds from public, anon, authenticated, service_role;
revoke all on public.payment_events from public, anon, authenticated, service_role;
grant select on public.payments, public.refunds, public.payment_events to authenticated;   -- RLS above decides which rows
grant select on public.payments, public.refunds, public.payment_events to service_role;     -- read only; writes happen only inside the functions below

-- ---------- 7. functions ----------
-- 7.1 Open (or reuse) the customer's unpaid order. The price is checked against the catalogue table: a mismatch with the code table is refused.
create or replace function public.commerce_open_order(p_owner uuid, p_product text, p_expected_paise integer, p_request_key text, p_test boolean)
  returns table (order_id uuid, reused boolean, amount_paise integer, razorpay_order_id text, provider_order_state text)
  language plpgsql security definer set search_path = public as $$
declare pr record; o record; v uuid;
begin
  if p_request_key is null or char_length(p_request_key) not between 8 and 100 then raise exception 'bad request key'; end if;
  if not exists (select 1 from auth.users where id = p_owner) then raise exception 'owner not found'; end if;
  select id, price_paise, available into pr from public.products where id = p_product;
  if not found then raise exception 'unknown product'; end if;
  if not pr.available then raise exception 'product unavailable'; end if;
  if pr.price_paise < 14900 or pr.price_paise <> p_expected_paise then raise exception 'price mismatch'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text || '|' || p_product, 12));
  select * into o from public.orders od where od.owner_id = p_owner and od.product_id = p_product and od.payment_status::text = 'pending'
    and od.provider_order_state in ('creating','created','ambiguous') for update;
  if found then
    if o.is_test <> p_test then
      if exists (select 1 from public.payments p where p.order_id = o.id and p.status in ('authorized','captured')) then raise exception 'open order has a payment and needs review'; end if;
      update public.orders set provider_order_state = 'failed', payment_status = 'failed', review_reason = 'superseded: payment mode changed' where id = o.id;
    else
      return query select o.id, true, o.amount_paise, o.razorpay_order_id, o.provider_order_state;
      return;
    end if;
  end if;
  begin
    insert into public.orders (owner_id, amount_paise, currency, payment_status, idempotency_key, product_id, is_test, provider_order_state)
      values (p_owner, pr.price_paise, 'INR', 'pending', p_request_key, p_product, p_test, 'creating') returning id into v;
  exception when unique_violation then
    select * into o from public.orders od where od.idempotency_key = p_request_key;
    if o.owner_id is distinct from p_owner then raise exception 'request key already used'; end if;
    return query select o.id, true, o.amount_paise, o.razorpay_order_id, o.provider_order_state;
    return;
  end;
  insert into public.order_items (order_id, product_id, unit_price_paise) values (v, p_product, pr.price_paise);
  insert into public.audit_logs (actor_id, action, entity, entity_id, meta) values (p_owner, 'order.created', 'order', v::text, jsonb_build_object('product', p_product, 'amount', pr.price_paise, 'test', p_test));
  return query select v, false, pr.price_paise, null::text, 'creating'::text;
end $$;

-- 7.2 Record the provider order id (idempotent; a different id is refused).
create or replace function public.commerce_attach_provider_order(p_order uuid, p_rzp_order text) returns void
  language plpgsql security definer set search_path = public as $$
declare o record;
begin
  if p_rzp_order is null or p_rzp_order !~ '^order_[A-Za-z0-9]{6,40}$' then raise exception 'bad provider order id'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'order not found'; end if;
  if o.razorpay_order_id is not null then
    if o.razorpay_order_id <> p_rzp_order then raise exception 'order already has a different provider order'; end if;
    return;
  end if;
  update public.orders set razorpay_order_id = p_rzp_order, provider_order_state = 'created', provider_attempts = provider_attempts + 1, updated_at = now() where id = p_order;
  insert into public.audit_logs (actor_id, action, entity, entity_id, meta) values (null, 'order.provider_created', 'order', p_order::text, jsonb_build_object('rzp_order', p_rzp_order));
end $$;

-- 7.3 The provider call failed (definitely) or its outcome is unknown (ambiguous: a timeout may have created an order on their side).
create or replace function public.commerce_provider_outcome(p_order uuid, p_state text, p_error text) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if p_state not in ('ambiguous','failed') then raise exception 'bad state'; end if;
  update public.orders set provider_order_state = p_state, provider_attempts = provider_attempts + 1, last_payment_failure = left(p_error, 200), updated_at = now()
   where id = p_order and razorpay_order_id is null and payment_status::text = 'pending' and provider_order_state in ('creating','ambiguous');
  insert into public.audit_logs (actor_id, action, entity, entity_id, meta) values (null, 'order.provider_' || p_state, 'order', p_order::text, jsonb_build_object('error', left(p_error, 120)));
end $$;

-- 7.4 Apply a payment fact obtained from the provider API or a verified webhook. ONE implementation for checkout verification, webhooks and reconciliation.
-- Atomic: if entitlement creation fails, nothing here is saved (the caller then flags the order for review and, for webhooks, returns an error so the provider retries).
create or replace function public.commerce_apply_payment(p_order uuid, p_payment text, p_rzp_order text, p_status text, p_amount integer, p_currency text,
  p_captured boolean, p_method text, p_source text, p_test boolean, p_failure_code text default null, p_failure_reason text default null) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare o record; pay record; rank_new int; rank_old int; made int; pname text; ref text;
begin
  if p_source not in ('checkout','webhook','reconcile') then raise exception 'bad source'; end if;
  if p_status not in ('created','authorized','captured','failed','refunded') then raise exception 'bad payment status'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'order not found'; end if;
  if o.razorpay_order_id is null or o.razorpay_order_id <> p_rzp_order then raise exception 'provider order does not match this order'; end if;
  if o.is_test <> p_test then raise exception 'payment mode does not match this order'; end if;
  if p_currency <> 'INR' or o.currency <> 'INR' then
    update public.orders set fulfilment_state = 'review', review_reason = 'currency_mismatch', updated_at = now() where id = o.id and fulfilment_state <> 'fulfilled';
    return jsonb_build_object('outcome', 'review', 'reason', 'currency_mismatch');
  end if;
  select * into pay from public.payments where razorpay_payment_id = p_payment for update;
  if found and pay.order_id <> o.id then raise exception 'payment belongs to another order'; end if;
  rank_new := case p_status when 'created' then 0 when 'authorized' then 1 when 'captured' then 2 when 'refunded' then 3 when 'failed' then 1 end;
  if found then rank_old := case pay.status when 'created' then 0 when 'authorized' then 1 when 'captured' then 2 when 'refunded' then 3 when 'failed' then 1 end; end if;

  if p_status = 'failed' then
    if found and pay.status in ('captured','refunded') then return jsonb_build_object('outcome', 'ignored_after_capture'); end if;
    insert into public.payments (order_id, razorpay_payment_id, razorpay_order_id, status, amount_paise, currency, captured, method, failure_code, failure_reason, is_test, verified_via)
      values (o.id, p_payment, p_rzp_order, 'failed', p_amount, 'INR', false, left(p_method, 30), left(p_failure_code, 80), left(p_failure_reason, 200), p_test, p_source)
      on conflict (razorpay_payment_id) do update set status = 'failed', failure_code = excluded.failure_code, failure_reason = excluded.failure_reason, updated_at = now()
        where public.payments.status in ('created','authorized','failed');
    if o.payment_status::text = 'pending' then update public.orders set last_payment_failure = left(coalesce(p_failure_reason, p_failure_code, 'payment failed'), 200), updated_at = now() where id = o.id; end if;
    return jsonb_build_object('outcome', 'failed');
  end if;

  if p_amount <> o.amount_paise then
    insert into public.payments (order_id, razorpay_payment_id, razorpay_order_id, status, amount_paise, currency, captured, method, is_test, verified_via)
      values (o.id, p_payment, p_rzp_order, p_status, p_amount, 'INR', p_captured, left(p_method, 30), p_test, p_source) on conflict (razorpay_payment_id) do nothing;
    update public.orders set fulfilment_state = 'review', review_reason = 'amount_mismatch', updated_at = now() where id = o.id and fulfilment_state <> 'fulfilled';
    insert into public.audit_logs (actor_id, action, entity, entity_id, meta) values (null, 'payment.amount_mismatch', 'order', o.id::text, jsonb_build_object('expected', o.amount_paise, 'got', p_amount, 'payment', p_payment));
    return jsonb_build_object('outcome', 'review', 'reason', 'amount_mismatch');
  end if;

  if not (p_status = 'captured' and p_captured) then
    -- created / authorized (not yet captured): record, never fulfil
    insert into public.payments (order_id, razorpay_payment_id, razorpay_order_id, status, amount_paise, currency, captured, method, is_test, verified_via)
      values (o.id, p_payment, p_rzp_order, p_status, p_amount, 'INR', false, left(p_method, 30), p_test, p_source)
      on conflict (razorpay_payment_id) do update set status = excluded.status, updated_at = now() where rank_old is not null and rank_new > rank_old and public.payments.status not in ('captured','refunded');
    return jsonb_build_object('outcome', case when p_status = 'authorized' then 'authorized' else 'recorded' end);
  end if;

  -- captured
  if o.payment_status::text = 'paid' and o.razorpay_payment_id is distinct from p_payment then
    insert into public.payments (order_id, razorpay_payment_id, razorpay_order_id, status, amount_paise, currency, captured, method, is_test, verified_via)
      values (o.id, p_payment, p_rzp_order, 'captured', p_amount, 'INR', true, left(p_method, 30), p_test, p_source) on conflict (razorpay_payment_id) do nothing;
    update public.orders set review_reason = coalesce(review_reason, 'duplicate_payment'), updated_at = now() where id = o.id;
    insert into public.audit_logs (actor_id, action, entity, entity_id, meta) values (null, 'payment.duplicate', 'order', o.id::text, jsonb_build_object('payment', p_payment));
    return jsonb_build_object('outcome', 'duplicate_payment');
  end if;
  if o.payment_status::text in ('paid','refunded') then return jsonb_build_object('outcome', case when o.payment_status::text = 'refunded' then 'already_refunded' else 'already_fulfilled' end); end if;
  if o.payment_status::text <> 'pending' and o.payment_status::text <> 'failed' then raise exception 'order is not payable (%)', o.payment_status; end if;

  insert into public.payments (order_id, razorpay_payment_id, razorpay_order_id, status, amount_paise, currency, captured, method, is_test, verified_via)
    values (o.id, p_payment, p_rzp_order, 'captured', p_amount, 'INR', true, left(p_method, 30), p_test, p_source)
    on conflict (razorpay_payment_id) do update set status = 'captured', captured = true, verified_via = excluded.verified_via, updated_at = now() where public.payments.status in ('created','authorized','failed');
  update public.orders set payment_status = 'paid', razorpay_payment_id = p_payment, paid_at = now(), fulfilment_state = 'pending', provider_order_state = 'created',
    review_reason = null, updated_at = now() where id = o.id;
  made := public.create_entitlements_for_order(o.id);
  update public.orders set fulfilment_state = 'fulfilled', fulfilled_at = now() where id = o.id;
  select name into pname from public.products where id = o.product_id;
  ref := upper(left(o.id::text, 8));
  perform public.enqueue_email('purchase_receipt', o.owner_id, null, 'purchase:' || o.id::text,
    jsonb_build_object('orderRef', ref, 'productName', pname, 'amountPaise', o.amount_paise, 'paymentRef', p_payment, 'paidAt', now(), 'isTest', o.is_test, 'pack', (select kind = 'pack' from public.products where id = o.product_id)));
  insert into public.audit_logs (actor_id, action, entity, entity_id, meta) values (null, 'payment.fulfilled', 'order', o.id::text, jsonb_build_object('payment', p_payment, 'source', p_source, 'entitlements', made, 'test', o.is_test));
  return jsonb_build_object('outcome', 'fulfilled', 'entitlements', made);
end $$;

-- 7.5 Put an order in front of an administrator (e.g. fulfilment raised an error). Never touches a fulfilled order.
create or replace function public.commerce_flag_order(p_order uuid, p_reason text) returns void
  language plpgsql security definer set search_path = public as $$
begin
  -- a fulfilled order keeps its fulfilment state (the customer keeps what they bought); only the review reason is recorded for the administrator
  update public.orders set fulfilment_state = case when fulfilment_state = 'fulfilled' then fulfilment_state else 'review' end, review_reason = left(p_reason, 120), updated_at = now() where id = p_order;
  insert into public.audit_logs (actor_id, action, entity, entity_id, meta) values (null, 'order.flagged', 'order', p_order::text, jsonb_build_object('reason', left(p_reason, 120)));
end $$;

-- 7.6 Webhook event ledger: begin returns 'new' | 'retry' (seen but not finished) | 'duplicate' (already processed).
create or replace function public.commerce_event_begin(p_event_id text, p_event text, p_payment_id text, p_order uuid, p_summary jsonb) returns text
  language plpgsql security definer set search_path = public as $$
declare e record;
begin
  if p_event_id is null or char_length(p_event_id) not between 3 and 100 then raise exception 'bad event id'; end if;
  insert into public.payment_events (razorpay_event_id, order_id, event, payment_id, status, attempts, summary)
    values (p_event_id, p_order, left(p_event, 60), left(p_payment_id, 60), 'received', 1, coalesce(p_summary, '{}'::jsonb)) on conflict (razorpay_event_id) do nothing;
  if found then return 'new'; end if;
  select * into e from public.payment_events where razorpay_event_id = p_event_id for update;
  if e.status in ('processed','ignored') then return 'duplicate'; end if;
  update public.payment_events set attempts = attempts + 1, status = 'received' where razorpay_event_id = p_event_id;
  return 'retry';
end $$;
create or replace function public.commerce_event_finish(p_event_id text, p_status text, p_order uuid, p_error text) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if p_status not in ('processed','ignored','failed') then raise exception 'bad status'; end if;
  update public.payment_events set status = p_status, order_id = coalesce(p_order, order_id), error = left(p_error, 200), processed_at = case when p_status = 'failed' then null else now() end where razorpay_event_id = p_event_id;
end $$;

-- 7.7 Refund request (administrator only; the caller must be an admin account). Reserves the amount; the provider call happens afterwards.
create or replace function public.commerce_refund_request(p_order uuid, p_actor uuid, p_amount integer, p_reason text, p_request_key text)
  returns table (refund_id uuid, razorpay_payment_id text, amount_paise integer, reused boolean)
  language plpgsql security definer set search_path = public as $$
declare o record; pay record; reserved integer; rf record; v uuid;
begin
  if not exists (select 1 from public.user_roles where user_id = p_actor and role = 'admin') then raise exception 'administrator only'; end if;
  if p_reason is null or char_length(btrim(p_reason)) < 8 then raise exception 'a reason of at least 8 characters is required'; end if;
  if p_request_key is null or char_length(p_request_key) not between 8 and 100 then raise exception 'bad request key'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'order not found'; end if;
  select * into rf from public.refunds where request_key = p_request_key;
  if found then
    if rf.order_id <> p_order then raise exception 'request key already used'; end if;
    return query select rf.id, (select p.razorpay_payment_id from public.payments p where p.id = rf.payment_id), rf.amount_paise, true; return;
  end if;
  if o.payment_status::text <> 'paid' then raise exception 'only a paid order can be refunded'; end if;
  select * into pay from public.payments where order_id = o.id and status = 'captured' and captured order by created_at limit 1 for update;
  if not found then raise exception 'no captured payment on this order'; end if;
  select coalesce(sum(r.amount_paise), 0) into reserved from public.refunds r where r.payment_id = pay.id and r.status in ('requested','pending','processed');
  if p_amount is null or p_amount < 1 or p_amount > pay.amount_paise - reserved then raise exception 'refund amount exceeds the refundable balance'; end if;
  insert into public.refunds (order_id, payment_id, request_key, amount_paise, status, reason, requested_by) values (o.id, pay.id, p_request_key, p_amount, 'requested', left(p_reason, 300), p_actor) returning id into v;
  update public.orders set refund_state = 'pending', updated_at = now() where id = o.id;
  insert into public.audit_logs (actor_id, action, entity, entity_id, meta) values (p_actor, 'refund.requested', 'order', o.id::text, jsonb_build_object('refund', v, 'amount', p_amount, 'reason', left(p_reason, 120)));
  return query select v, pay.razorpay_payment_id, p_amount, false;
end $$;

-- 7.8 Provider outcome of the refund call.
create or replace function public.commerce_refund_attach(p_refund uuid, p_rzp_refund text, p_status text, p_error text) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if p_status not in ('pending','processed','failed') then raise exception 'bad status'; end if;
  if p_status = 'failed' then
    update public.refunds set status = 'failed', failure = left(p_error, 300), updated_at = now() where id = p_refund and status = 'requested';
    perform public.commerce_recompute_refund(p_refund);
  else
    update public.refunds set razorpay_refund_id = coalesce(razorpay_refund_id, p_rzp_refund), status = p_status, updated_at = now() where id = p_refund and status in ('requested','pending');
    perform public.commerce_recompute_refund(p_refund);
  end if;
end $$;

-- 7.9 Recompute the refund totals of an order from its refund rows (never regresses a processed refund).
create or replace function public.commerce_recompute_refund(p_refund uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare r record; pay record; done integer; pend integer; st text;
begin
  select * into r from public.refunds where id = p_refund;
  if not found then return; end if;
  select * into pay from public.payments where id = r.payment_id for update;
  select coalesce(sum(amount_paise) filter (where status = 'processed'), 0), coalesce(sum(amount_paise) filter (where status in ('requested','pending')), 0) into done, pend from public.refunds where payment_id = pay.id;
  update public.payments set amount_refunded_paise = least(done, amount_paise), status = case when done >= amount_paise then 'refunded' else status end, updated_at = now() where id = pay.id;
  st := case when done >= pay.amount_paise then 'refunded' when pend > 0 then 'pending' when done > 0 then 'partial'
             when exists (select 1 from public.refunds where payment_id = pay.id and status = 'failed') then 'failed' else 'none' end;
  update public.orders set refund_state = st, payment_status = case when st = 'refunded' then 'refunded'::payment_status else payment_status end,
    review_reason = case when st = 'refunded' then coalesce(review_reason, 'refunded: entitlements and published gifts are not revoked until a refund access policy is approved') else review_reason end,
    updated_at = now() where id = r.order_id;
end $$;

-- 7.10 Refund facts from webhooks or reconciliation (also covers a refund created directly in the Razorpay dashboard).
create or replace function public.commerce_apply_refund(p_rzp_refund text, p_rzp_payment text, p_status text, p_amount integer, p_source text) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare pay record; r record; v uuid; st text; o record;
begin
  if p_status not in ('created','pending','processed','failed') then raise exception 'bad refund status'; end if;
  st := case p_status when 'processed' then 'processed' when 'failed' then 'failed' else 'pending' end;
  select * into pay from public.payments where razorpay_payment_id = p_rzp_payment;
  if not found then return jsonb_build_object('outcome', 'unknown_payment'); end if;
  select * into o from public.orders where id = pay.order_id for update;
  select * into r from public.refunds where razorpay_refund_id = p_rzp_refund for update;
  if not found then
    if p_amount is null or p_amount < 1 then return jsonb_build_object('outcome', 'bad_amount'); end if;
    insert into public.refunds (order_id, payment_id, razorpay_refund_id, request_key, amount_paise, status, reason, requested_by)
      values (pay.order_id, pay.id, p_rzp_refund, 'rzp:' || p_rzp_refund, p_amount, st, 'Created outside this application (provider dashboard)', null)
      on conflict (request_key) do nothing returning id into v;
    if v is null then select id into v from public.refunds where request_key = 'rzp:' || p_rzp_refund; end if;
  else
    v := r.id;
    if r.status = 'processed' then return jsonb_build_object('outcome', 'already_processed'); end if;
    update public.refunds set status = st, updated_at = now(), failure = case when st = 'failed' then coalesce(failure, 'provider reported failure') else failure end where id = r.id;
  end if;
  perform public.commerce_recompute_refund(v);
  insert into public.audit_logs (actor_id, action, entity, entity_id, meta) values (null, 'refund.' || st, 'order', pay.order_id::text, jsonb_build_object('refund', p_rzp_refund, 'amount', p_amount, 'source', p_source));
  if st = 'processed' then
    perform public.enqueue_email('refund_update', o.owner_id, null, 'refund:' || p_rzp_refund || ':processed', jsonb_build_object('orderRef', upper(left(o.id::text, 8)), 'amountPaise', p_amount, 'isTest', o.is_test));
  end if;
  return jsonb_build_object('outcome', st);
end $$;

-- 7.11 Administrator views (the route checks the session; the function re-checks the role).
create or replace function public.commerce_admin_summary(p_actor uuid) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare res jsonb := '{}'::jsonb; t boolean; j jsonb;
begin
  if not exists (select 1 from public.user_roles where user_id = p_actor and role = 'admin') then raise exception 'administrator only'; end if;
  foreach t in array array[false, true] loop
    select jsonb_build_object(
      'captured_paise', coalesce(sum(amount_paise) filter (where payment_status::text in ('paid','refunded')), 0),
      'fulfilled', count(*) filter (where fulfilment_state = 'fulfilled'),
      'pending', count(*) filter (where payment_status::text = 'pending' and provider_order_state in ('created','creating','ambiguous')),
      'failed', count(*) filter (where payment_status::text = 'failed'),
      'review', count(*) filter (where fulfilment_state = 'review' or provider_order_state = 'ambiguous' or review_reason is not null),
      'refunded_paise', coalesce((select sum(r.amount_paise) from public.refunds r join public.orders ro on ro.id = r.order_id where r.status = 'processed' and ro.is_test = t), 0),
      'refund_pending', count(*) filter (where refund_state = 'pending')
    ) into j from public.orders where is_test = t and payment_status::text <> 'waived';
    res := res || jsonb_build_object(case when t then 'test' else 'live' end, j);
  end loop;
  return res;
end $$;

-- 7.12 Orders the reconciliation job should look at against the provider.
create or replace function public.commerce_reconcile_candidates(p_older interval default interval '10 minutes', p_limit integer default 50)
  returns table (order_id uuid, razorpay_order_id text, amount_paise integer, is_test boolean, payment_status text, provider_order_state text, fulfilment_state text)
  language sql security definer set search_path = public as $$
  select o.id, o.razorpay_order_id, o.amount_paise, o.is_test, o.payment_status::text, o.provider_order_state, o.fulfilment_state
  from public.orders o
  where o.razorpay_order_id is not null and o.updated_at < now() - p_older
    and ((o.payment_status::text = 'pending' and o.provider_order_state in ('created','ambiguous')) or o.fulfilment_state in ('pending','review'))
  order by o.updated_at limit greatest(1, least(p_limit, 100));
$$;

-- ---------- 8. grants: service_role only ----------
revoke all on function public.commerce_open_order(uuid, text, integer, text, boolean) from public, anon, authenticated;
revoke all on function public.commerce_attach_provider_order(uuid, text) from public, anon, authenticated;
revoke all on function public.commerce_provider_outcome(uuid, text, text) from public, anon, authenticated;
revoke all on function public.commerce_apply_payment(uuid, text, text, text, integer, text, boolean, text, text, boolean, text, text) from public, anon, authenticated;
revoke all on function public.commerce_flag_order(uuid, text) from public, anon, authenticated;
revoke all on function public.commerce_event_begin(text, text, text, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.commerce_event_finish(text, text, uuid, text) from public, anon, authenticated;
revoke all on function public.commerce_refund_request(uuid, uuid, integer, text, text) from public, anon, authenticated;
revoke all on function public.commerce_refund_attach(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.commerce_recompute_refund(uuid) from public, anon, authenticated;
revoke all on function public.commerce_apply_refund(text, text, text, integer, text) from public, anon, authenticated;
revoke all on function public.commerce_admin_summary(uuid) from public, anon, authenticated;
revoke all on function public.commerce_reconcile_candidates(interval, integer) from public, anon, authenticated;
grant execute on function public.commerce_open_order(uuid, text, integer, text, boolean) to service_role;
grant execute on function public.commerce_attach_provider_order(uuid, text) to service_role;
grant execute on function public.commerce_provider_outcome(uuid, text, text) to service_role;
grant execute on function public.commerce_apply_payment(uuid, text, text, text, integer, text, boolean, text, text, boolean, text, text) to service_role;
grant execute on function public.commerce_flag_order(uuid, text) to service_role;
grant execute on function public.commerce_event_begin(text, text, text, uuid, jsonb) to service_role;
grant execute on function public.commerce_event_finish(text, text, uuid, text) to service_role;
grant execute on function public.commerce_refund_request(uuid, uuid, integer, text, text) to service_role;
grant execute on function public.commerce_refund_attach(uuid, text, text, text) to service_role;
grant execute on function public.commerce_apply_refund(text, text, text, integer, text) to service_role;
grant execute on function public.commerce_admin_summary(uuid) to service_role;
grant execute on function public.commerce_reconcile_candidates(interval, integer) to service_role;

-- ============================================================================================================================
-- VERIFICATION (read-only; run after applying). Expected results are in the comments.
--   select count(*) from information_schema.columns where table_schema='public' and table_name='orders' and column_name in ('is_test','provider_order_state','fulfilment_state','refund_state','review_reason','paid_at','fulfilled_at');   -- 7
--   select to_regclass('public.payments') is not null, to_regclass('public.refunds') is not null;                                                                  -- true, true
--   select proname, has_function_privilege('anon', p.oid, 'execute') anon, has_function_privilege('authenticated', p.oid, 'execute') authed, has_function_privilege('service_role', p.oid, 'execute') svc
--     from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname='public' and proname like 'commerce\_%' order by 1;                              -- anon=false, authed=false, svc=true for all 13 rows
--   select has_table_privilege('authenticated','public.payments','select'), has_table_privilege('authenticated','public.payments','insert');                        -- true, false
--   select has_table_privilege('service_role','public.payments','select'), has_table_privilege('service_role','public.payments','insert'), has_table_privilege('service_role','public.orders','update');  -- true, false, false
--   select tablename, rowsecurity from pg_tables where schemaname='public' and tablename in ('payments','refunds','payment_events');                               -- all true
-- ROLLBACK (only before any payment exists; afterwards it destroys payment evidence, so it is NOT recommended once real money has moved):
--   drop function if exists public.commerce_reconcile_candidates(interval, integer), public.commerce_admin_summary(uuid), public.commerce_apply_refund(text, text, text, integer, text),
--     public.commerce_recompute_refund(uuid), public.commerce_refund_attach(uuid, text, text, text), public.commerce_refund_request(uuid, uuid, integer, text, text),
--     public.commerce_event_finish(text, text, uuid, text), public.commerce_event_begin(text, text, text, uuid, jsonb), public.commerce_flag_order(uuid, text),
--     public.commerce_apply_payment(uuid, text, text, text, integer, text, boolean, text, text, boolean, text, text), public.commerce_provider_outcome(uuid, text, text),
--     public.commerce_attach_provider_order(uuid, text), public.commerce_open_order(uuid, text, integer, text, boolean);
--   drop table if exists public.refunds; drop table if exists public.payments;   -- (the added orders/payment_events columns and email template values are harmless and may stay)
