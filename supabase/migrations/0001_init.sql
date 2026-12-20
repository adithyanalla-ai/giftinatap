-- GiftInATap initial schema. REVIEW BEFORE APPLYING. Nothing in this repository runs it automatically.
-- Apply with the Supabase CLI against the approved project only:  supabase db push
-- Money is integer paise. All timestamps are timestamptz. RLS is enabled on every table.

create extension if not exists pgcrypto;

-- ---------- enums ----------
create type gift_status as enum ('draft', 'published', 'unpublished', 'archived');
create type payment_status as enum ('pending', 'paid', 'failed', 'refunded');
create type response_kind as enum ('rsvp', 'reaction', 'proposal');
create type app_role as enum ('customer', 'support', 'admin');

-- ---------- profiles & roles ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  created_at timestamptz not null default now()
);
create table public.user_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role app_role not null,
  primary key (user_id, role)
);
create or replace function public.has_role(r app_role) returns boolean
  language sql stable security definer set search_path = public as
  $$ select exists (select 1 from public.user_roles where user_id = auth.uid() and role = r) $$;

-- ---------- templates (ids mirror src/lib/templates/types.ts) ----------
create table public.templates (
  id text primary key,
  name text not null,
  available boolean not null default true,
  price_paise integer check (price_paise is null or price_paise > 0)  -- null until the owner approves a price
);
insert into public.templates (id, name) values
 ('birthday-wonderland','Birthday Wonderland'),('royal-vows','The Royal Vows'),('sacred-beginnings','Sacred Beginnings'),
 ('secret-celebration','The Secret Celebration'),('under-the-stars','Under the Stars'),('little-memories','Our Little Memories'),
 ('will-you-be-mine','Will You Be Mine?'),('my-favourite-human','My Favourite Human'),('partners-in-crime','Partners in Crime'),
 ('sorry-my-favourite-person','Sorry, My Favourite Person'),('reasons-youre-special','Reasons You''re Special'),('little-birthday-surprise','Little Birthday Surprise');

-- ---------- gifts ----------
create table public.gifts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  template_id text not null references public.templates (id),
  name text not null check (char_length(name) between 1 and 80),
  slug text unique check (slug ~ '^[A-Za-z0-9_-]{8,64}$'),         -- unguessable, set at publish time only
  status gift_status not null default 'draft',
  content jsonb not null check (pg_column_size(content) < 262144),   -- GiftContent, photos hold storage paths only
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  constraint published_has_slug check (status <> 'published' or slug is not null)
);
create index gifts_owner_idx on public.gifts (owner_id, updated_at desc);
create index gifts_status_idx on public.gifts (status);

create table public.gift_media (
  id uuid primary key default gen_random_uuid(),
  gift_id uuid not null references public.gifts (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  slot_id text not null,
  storage_path text not null unique,           -- gift-media/<owner_id>/<gift_id>/<slot_id>.webp
  bytes integer not null check (bytes > 0 and bytes <= 5242880),
  mime text not null check (mime in ('image/webp','image/jpeg','image/png')),
  created_at timestamptz not null default now(),
  unique (gift_id, slot_id)
);

-- ---------- orders & payments ----------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  gift_id uuid not null references public.gifts (id) on delete restrict,
  owner_id uuid not null references auth.users (id) on delete restrict,
  amount_paise integer not null check (amount_paise >= 0),   -- computed server side from templates.price_paise
  currency text not null default 'INR' check (currency = 'INR'),
  razorpay_order_id text unique,
  razorpay_payment_id text unique,
  payment_status payment_status not null default 'pending',
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_owner_idx on public.orders (owner_id, created_at desc);
create table public.payment_events (
  razorpay_event_id text primary key,          -- idempotency: a retried webhook cannot be applied twice
  order_id uuid references public.orders (id),
  event text not null,
  received_at timestamptz not null default now()
);

-- ---------- recipient responses ----------
create table public.responses (
  id uuid primary key default gen_random_uuid(),
  gift_id uuid not null references public.gifts (id) on delete cascade,
  kind response_kind not null,
  payload jsonb not null check (pg_column_size(payload) < 8192),
  created_at timestamptz not null default now()
);
create index responses_gift_idx on public.responses (gift_id, created_at desc);

-- ---------- row level security ----------
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.templates enable row level security;
alter table public.gifts enable row level security;
alter table public.gift_media enable row level security;
alter table public.orders enable row level security;
alter table public.payment_events enable row level security;
alter table public.responses enable row level security;

create policy profiles_self on public.profiles for all using (id = auth.uid()) with check (id = auth.uid());
create policy roles_read_self on public.user_roles for select using (user_id = auth.uid());
create policy templates_read on public.templates for select using (true);
create policy templates_admin on public.templates for all using (public.has_role('admin')) with check (public.has_role('admin'));

-- Owners manage their own gifts. Publishing (status -> published, slug) is done ONLY by the server with the service role
-- after payment is verified, so owners cannot self-publish: they cannot set these columns.
create policy gifts_owner_read on public.gifts for select using (owner_id = auth.uid());
create policy gifts_owner_insert on public.gifts for insert with check (owner_id = auth.uid() and status = 'draft' and slug is null);
create policy gifts_owner_update on public.gifts for update using (owner_id = auth.uid() and status in ('draft','unpublished'))
  with check (owner_id = auth.uid() and status in ('draft','unpublished','archived') and slug is not distinct from (select g.slug from public.gifts g where g.id = gifts.id));
create policy gifts_owner_delete on public.gifts for delete using (owner_id = auth.uid());
create policy gifts_admin_read on public.gifts for select using (public.has_role('admin') or public.has_role('support'));
-- NOTE: there is intentionally NO anonymous select policy. Recipients are served by a server route using the service role,
-- which returns only content of status = 'published' and not expired, looked up by slug.

create policy media_owner on public.gift_media for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy orders_owner_read on public.orders for select using (owner_id = auth.uid());
create policy orders_admin_read on public.orders for select using (public.has_role('admin'));
-- no insert/update policies on orders or payment_events: only the server (service role) writes them.
create policy responses_owner_read on public.responses for select using (exists (select 1 from public.gifts g where g.id = gift_id and g.owner_id = auth.uid()));
-- recipients cannot read or write responses directly; submissions go through a validating server route.

-- ---------- storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gift-media', 'gift-media', false, 5242880, array['image/webp','image/jpeg','image/png'])
on conflict (id) do nothing;
create policy gift_media_owner_rw on storage.objects for all
  using (bucket_id = 'gift-media' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'gift-media' and (storage.foldername(name))[1] = auth.uid()::text);
-- Recipients receive short-lived signed URLs minted by the server for published gifts only. The bucket is never public.

-- ---------- housekeeping ----------
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
create trigger gifts_touch before update on public.gifts for each row execute function public.touch_updated_at();
create trigger orders_touch before update on public.orders for each row execute function public.touch_updated_at();
