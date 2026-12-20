-- GiftInATap 0002: products, Signature Gift Packs, order items, entitlements, enquiries + notification outbox.
-- DRAFT FOR REVIEW. Not applied to any project. Nothing in this repository runs it automatically.
-- Apply with the Supabase CLI against the approved project only:  supabase db push
-- Money is integer paise. Prices below mirror src/lib/catalog (the code table is authoritative until the sync check in
-- docs/supabase-setup.md passes). Entitlements are created ONLY by the server (service role) after a verified payment.

-- ---------- approved launch prices for individual gifts ----------
update public.templates set price_paise = v.p from (values
  ('birthday-wonderland',17900),('royal-vows',29900),('sacred-beginnings',34900),('secret-celebration',14900),
  ('under-the-stars',19900),('little-memories',19900),('will-you-be-mine',17900),('my-favourite-human',17900),
  ('partners-in-crime',14900),('sorry-my-favourite-person',14900),('reasons-youre-special',14900),('little-birthday-surprise',14900)
) as v(id, p) where templates.id = v.id;
alter table public.templates drop constraint if exists templates_price_paise_check;
alter table public.templates add constraint templates_price_floor check (price_paise is null or price_paise >= 14900);

-- ---------- products: one row per sellable thing (an individual gift OR a pack) ----------
create type product_kind as enum ('gift', 'pack');
create table public.products (
  id text primary key,                                    -- template id for gifts; pack id (slug) for packs
  kind product_kind not null,
  name text not null,
  price_paise integer not null check (price_paise >= 14900),
  available boolean not null default true,
  template_id text references public.templates (id),     -- set for kind = 'gift'
  constraint gift_has_template check ((kind = 'gift') = (template_id is not null))
);
insert into public.products (id, kind, name, price_paise, template_id)
  select id, 'gift', name, price_paise, id from public.templates where price_paise is not null;
insert into public.products (id, kind, name, price_paise) values
  ('birthday-love-pack','pack','The Birthday Love Pack',39900),
  ('forever-us-pack','pack','The Forever Us Pack',42900),
  ('bestie-diaries-pack','pack','The Bestie Diaries Pack',37900),
  ('ultimate-celebration-pack','pack','The Ultimate Celebration Pack',37900),
  ('from-my-heart-pack','pack','The From My Heart Pack',37900),
  ('wedding-story-pack','pack','The Wedding Story Pack',59900);

create table public.pack_members (
  pack_id text not null references public.products (id) on delete cascade,
  template_id text not null references public.templates (id),
  position smallint not null check (position between 1 and 3),
  primary key (pack_id, position),
  unique (pack_id, template_id)                            -- three DIFFERENT experiences
);
insert into public.pack_members (pack_id, template_id, position) values
  ('birthday-love-pack','little-birthday-surprise',1),('birthday-love-pack','my-favourite-human',2),('birthday-love-pack','little-memories',3),
  ('forever-us-pack','will-you-be-mine',1),('forever-us-pack','under-the-stars',2),('forever-us-pack','my-favourite-human',3),
  ('bestie-diaries-pack','partners-in-crime',1),('bestie-diaries-pack','little-memories',2),('bestie-diaries-pack','reasons-youre-special',3),
  ('ultimate-celebration-pack','birthday-wonderland',1),('ultimate-celebration-pack','secret-celebration',2),('ultimate-celebration-pack','little-birthday-surprise',3),
  ('from-my-heart-pack','sorry-my-favourite-person',1),('from-my-heart-pack','reasons-youre-special',2),('from-my-heart-pack','my-favourite-human',3),
  ('wedding-story-pack','sacred-beginnings',1),('wedding-story-pack','little-memories',2),('wedding-story-pack','under-the-stars',3);

-- A pack must have exactly three members and a price below the sum of its members' prices (checked at commit).
create or replace function public.assert_pack_valid() returns trigger language plpgsql as $$
declare pid text := coalesce(new.pack_id, old.pack_id); n int; member_sum int; pk int;
begin
  select count(*), coalesce(sum(t.price_paise), 0) into n, member_sum from public.pack_members m join public.templates t on t.id = m.template_id where m.pack_id = pid;
  select price_paise into pk from public.products where id = pid;
  if n <> 3 then raise exception 'pack % must contain exactly 3 experiences (has %)', pid, n; end if;
  if pk is not null and pk >= member_sum then raise exception 'pack % must cost less than its combined individual value', pid; end if;
  return null;
end $$;
create constraint trigger pack_members_valid after insert or update or delete on public.pack_members
  deferrable initially deferred for each row execute function public.assert_pack_valid();

-- ---------- orders: one payment may cover a gift or a whole pack ----------
alter table public.orders alter column gift_id drop not null;                -- pack orders are not tied to a single gift
alter table public.orders add column product_id text references public.products (id);
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  product_id text not null references public.products (id),
  unit_price_paise integer not null check (unit_price_paise > 0),             -- copied from products at order time, never from the client
  created_at timestamptz not null default now(),
  unique (order_id, product_id)
);
create index order_items_order_idx on public.order_items (order_id);

-- ---------- entitlements: the right to publish ONE gift ----------
create type entitlement_status as enum ('unused', 'attached', 'consumed', 'revoked');
create table public.entitlements (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete restrict,
  order_id uuid not null references public.orders (id) on delete restrict,
  order_item_id uuid not null references public.order_items (id) on delete restrict,
  pack_id text references public.products (id),                              -- null for a single-gift purchase
  template_id text not null references public.templates (id),
  slot smallint not null check (slot between 1 and 3),
  status entitlement_status not null default 'unused',
  gift_id uuid unique references public.gifts (id) on delete set null,       -- at most one gift per entitlement
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (order_item_id, slot),                                              -- retried webhooks cannot create duplicates
  constraint consumed_has_gift check (status <> 'consumed' or gift_id is not null)
);
create index entitlements_owner_idx on public.entitlements (owner_id, status);
alter table public.gifts add column entitlement_id uuid unique references public.entitlements (id);

-- Server-only: after a VERIFIED payment, create 1 entitlement (gift) or 3 (pack). Idempotent.
create or replace function public.create_entitlements_for_order(p_order uuid) returns int
  language plpgsql security definer set search_path = public as $$
declare o record; it record; made int := 0; r int;
begin
  select * into o from public.orders where id = p_order and payment_status = 'paid';
  if not found then raise exception 'order % is not paid', p_order; end if;
  for it in select i.id, i.product_id, p.kind, p.template_id from public.order_items i join public.products p on p.id = i.product_id where i.order_id = p_order loop
    if it.kind = 'gift' then
      insert into public.entitlements (owner_id, order_id, order_item_id, template_id, slot) values (o.owner_id, o.id, it.id, it.template_id, 1) on conflict (order_item_id, slot) do nothing;
      get diagnostics r = row_count; made := made + r;
    else
      insert into public.entitlements (owner_id, order_id, order_item_id, pack_id, template_id, slot)
        select o.owner_id, o.id, it.id, it.product_id, m.template_id, m.position from public.pack_members m where m.pack_id = it.product_id
        on conflict (order_item_id, slot) do nothing;
      get diagnostics r = row_count; made := made + r;
    end if;
  end loop;
  return made;
end $$;

-- Server-only: attach an entitlement to a draft and publish it atomically. The entitlement must be the owner's, unused, and for the same template.
create or replace function public.publish_gift_with_entitlement(p_gift uuid, p_entitlement uuid, p_slug text) returns void
  language plpgsql security definer set search_path = public as $$
declare g record; e record;
begin
  select * into g from public.gifts where id = p_gift for update;
  select * into e from public.entitlements where id = p_entitlement for update;
  if g.id is null or e.id is null then raise exception 'not found'; end if;
  if g.owner_id <> e.owner_id then raise exception 'entitlement belongs to another customer'; end if;
  if e.template_id <> g.template_id then raise exception 'entitlement is for a different experience'; end if;
  if e.status not in ('unused','attached') or (e.gift_id is not null and e.gift_id <> g.id) then raise exception 'entitlement is not available'; end if;
  update public.entitlements set status = 'consumed', gift_id = g.id, consumed_at = now() where id = e.id;
  update public.gifts set entitlement_id = e.id, status = 'published', slug = p_slug, published_at = now() where id = g.id;
end $$;
revoke all on function public.create_entitlements_for_order(uuid) from public, anon, authenticated;
revoke all on function public.publish_gift_with_entitlement(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.create_entitlements_for_order(uuid) to service_role;
grant execute on function public.publish_gift_with_entitlement(uuid, uuid, text) to service_role;

-- ---------- enquiries + durable notification outbox (future Supabase + Formspree dual delivery) ----------
create type notification_status as enum ('pending', 'sent', 'failed', 'abandoned');
create table public.enquiries (
  id uuid primary key default gen_random_uuid(),
  request_key text not null unique,                                          -- client key: a double click cannot create two rows
  type text not null check (type in ('contact','support','custom-gift','wedding-enquiry','pack-enquiry','publish-interest','content-report')),
  name text not null check (char_length(name) between 1 and 80),
  email text not null check (char_length(email) <= 120),
  phone text check (char_length(phone) <= 20),
  product_kind product_kind,
  product_id text references public.products (id),
  product_name text,
  configured_price_paise integer,
  message text check (char_length(message) <= 1500),
  source_page text not null check (char_length(source_page) <= 200),
  privacy_acknowledged boolean not null check (privacy_acknowledged),
  created_at timestamptz not null default now()
);
create index enquiries_created_idx on public.enquiries (created_at desc);
create table public.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.enquiries (id) on delete cascade,
  provider text not null default 'formspree',
  status notification_status not null default 'pending',
  attempts smallint not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  last_http_status integer,
  last_error text,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  unique (enquiry_id, provider)                                              -- one successful notification per enquiry per provider
);
create index outbox_due_idx on public.notification_outbox (next_attempt_at) where status in ('pending','failed');

-- ---------- row level security ----------
alter table public.products enable row level security;
alter table public.pack_members enable row level security;
alter table public.order_items enable row level security;
alter table public.entitlements enable row level security;
alter table public.enquiries enable row level security;
alter table public.notification_outbox enable row level security;

create policy products_read on public.products for select using (true);
create policy products_admin on public.products for all using (public.has_role('admin')) with check (public.has_role('admin'));
create policy pack_members_read on public.pack_members for select using (true);
create policy pack_members_admin on public.pack_members for all using (public.has_role('admin')) with check (public.has_role('admin'));
create policy order_items_owner_read on public.order_items for select using (exists (select 1 from public.orders o where o.id = order_id and o.owner_id = auth.uid()));
create policy entitlements_owner_read on public.entitlements for select using (owner_id = auth.uid());
create policy entitlements_admin_read on public.entitlements for select using (public.has_role('admin') or public.has_role('support'));
-- No insert/update/delete policies on order_items, entitlements, enquiries or notification_outbox: only the server (service role) writes them.
create policy enquiries_admin_read on public.enquiries for select using (public.has_role('admin') or public.has_role('support'));
create policy outbox_admin_read on public.notification_outbox for select using (public.has_role('admin'));
