# Supabase setup and verification (V5.2 handoff)

**Status:** the SQL is written and has been run end to end against an in-process Postgres (`npm run test:db`, 71 checks). **No migration has been applied to any Supabase project, and no live Supabase credential has been used.** The dedicated project is named **GiftInATap**. Never apply anything to the unrelated "Hyd CCS" project.

## 0. Before touching any project

1. In the Supabase dashboard, open the project and confirm its **name is GiftInATap** and note its **project ref**. Check the ref against the URL you will put in `NEXT_PUBLIC_SUPABASE_URL` (`https://<ref>.supabase.co`). Stop if it is any other project.
2. Take a backup (Dashboard, Database, Backups) even though the project is empty.
3. Review all three migration files once. Nothing runs them automatically.

## 1. Migration order (exact)

| Order | File | Creates |
|---|---|---|
| 1 | `supabase/migrations/0001_init.sql` | enums, `profiles`, `user_roles` + `has_role()`, `templates` (12 ids), `gifts`, `gift_media`, `orders`, `payment_events`, `responses`, RLS, private `gift-media` bucket and policies, `updated_at` triggers |
| 2 | `supabase/migrations/0002_packs_entitlements_enquiries.sql` | approved prices, `products` (12 gifts + 6 packs), `pack_members`, `order_items`, `entitlements`, `create_entitlements_for_order()`, `enquiries`, `notification_outbox` |
| 3 | `supabase/migrations/0003_snapshots_audit_workspaces.sql` | profile auto-create trigger, owner column-level update grants, media ownership check, `client_draft_id` (idempotent local import), `gift_versions` snapshots, append-only `audit_logs`, `publish_gift_with_entitlement()` v2, `unpublish_gift()`, `pack_workspaces` + `pack_workspace_gifts`, enquiry abuse columns, outbox worker functions `claim_due_notifications()` and `finish_notification()` |

Apply with the Supabase CLI linked to the verified project:

```bash
supabase link --project-ref <GiftInATap project ref>
supabase db push        # applies 0001, 0002, 0003 in filename order
supabase migration list # all three must show as applied
```

or paste each file into the SQL editor in the order above. Migration 0003 drops and recreates `publish_gift_with_entitlement` because its return type changed.

## 2. Environment variables

Set these in Vercel (Project, Settings, Environment Variables). Use Preview values pointing at the same dedicated project until a separate production project exists. **Never commit any value.** `.env.example` holds names only.

| Variable | Scope | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | public | project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | anon (publishable) key; safe in the browser only because RLS is on |
| `SUPABASE_SERVICE_ROLE_KEY` | **server only** | bypasses RLS. Never prefix with `NEXT_PUBLIC_`, never log it, never send it to the browser |
| `NEXT_PUBLIC_AUTH_ENABLED` | public | `true` once auth is configured |
| `NEXT_PUBLIC_DATABASE_ENABLED` | public | `true` once migrations are applied and verified |
| `NEXT_PUBLIC_STORAGE_ENABLED` | public | `true` once the bucket policies are verified |
| `NEXT_PUBLIC_PUBLISHING_ENABLED` | public | keep `false` until payments and entitlements are live |
| `NEXT_PUBLIC_SITE_URL` | public | canonical origin, for example `https://giftinatap.vercel.app`; used by the sitemap, robots and share links. Falls back to the Vercel production host |
| `FORMSPREE_ENDPOINT` | server | enquiry notification endpoint |
| `SUBMISSION_RATE_MAX` | server | enquiries per 10 minutes per client (default 5) |
| `ADMIN_EMAILS` | server | allow-list that is checked **in addition to** the `admin` database role |
| `CRON_SECRET` | server | bearer secret for the outbox worker route (see section 6) |
| `DEMO_FIXTURES` | server | must be unset on any deployment that serves real customers |

`GET /api/capabilities` lists which of these are missing, never their values.

## 3. Authentication configuration

Dashboard, Authentication:

1. Providers: enable **Email** (confirm email **on**). Add Google only after an OAuth client exists for the exact redirect URL.
2. URL configuration: **Site URL** = the canonical origin. Redirect URLs: `<origin>/account/verify-email`, `<origin>/account/reset-password`, `<origin>/account/login`, plus the Vercel preview pattern if previews should sign in.
3. Password policy: minimum 10 characters; enable leaked-password protection where the plan allows it.
4. Email templates: use the confirmation and recovery templates with the GiftInATap name. Do not invent a support address; use the owner-approved one.
5. SMTP: configure the owner's custom SMTP before launch. The built-in sender is rate-limited and for testing only.
6. Create the first administrator by SQL only, after that person has signed up:

```sql
insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users where email = '<owner email>';
```

There is deliberately no client path that grants roles (verified by test: "customers cannot grant themselves a role").

## 4. Storage configuration

`0001` creates the private `gift-media` bucket (5 MB limit, webp/jpeg/png only) and a per-owner folder policy. After applying, confirm in Dashboard, Storage that the bucket is **not public**. Object paths are `<user id>/<gift id>/<slot>.webp`. Recipients never get bucket access: the server mints short-lived signed URLs for a published gift's snapshot only.

## 5. Application adapters still to wire (V5.2)

The contracts and tests exist; the Supabase-backed implementations replace the stubs:

- `AuthService` in `src/lib/auth.ts`
- `GiftRepository` in `src/lib/gifts/repository.ts` (cloud drafts, `client_draft_id` import, pack workspaces)
- `PhotoStore` in `src/lib/storage/photo-store.ts` (signed uploads)
- publish route calling `publish_gift_with_entitlement()` with the service role after the server-side entitlement lookup
- enquiry route inserting `enquiries` plus `notification_outbox` before returning
- admin gate in `src/lib/server/admin.ts` (session, `has_role('admin')`, then `ADMIN_EMAILS`)

## 6. Notification worker

Enquiries are written to `enquiries` and `notification_outbox` first, then delivered to Formspree. A worker (a scheduled call to the protected route; the schedule is set in the integration phase because Vercel Cron frequency depends on the plan) calls `claim_due_notifications(10, '<worker id>')`, posts each row to `FORMSPREE_ENDPOINT`, then `finish_notification(id, http_status, error)`. Back-off is 2, 4, 8, 16, 32 minutes, then `abandoned` after six attempts. The worker logic is `src/lib/submissions/outbox.ts` and the protected route is `GET /api/cron/outbox` (bearer `CRON_SECRET`, at least 16 characters; it answers 503 until the database adapter exists). Two workers can never claim the same row; a crashed worker's lock expires after five minutes; a `sent` row can never revert.

## 7. Verification procedure (run after applying, in this order)

1. `supabase migration list` shows 0001, 0002, 0003.
2. Dashboard, Database, Advisors: security advisor shows **no** table without RLS and no exposed `security definer` function granted to `anon` or `authenticated`.
3. SQL editor: `select count(*) from public.templates;` returns 12. Compare `select id, price_paise from public.products where kind = 'pack';` with `src/lib/catalog/packs.ts` (the code table is authoritative): birthday-love 39900, forever-us 42900, bestie-diaries 37900, ultimate-celebration 37900, from-my-heart 37900, wedding-story 59900.
4. Re-run the isolation checks against the live project with two throwaway accounts: copy the scenarios in `tests/db/rls.test.mjs` (every `ok(...)` line is one check) and confirm identical results through the REST API with each user's JWT. A customer must never read another customer's gift, media, order, entitlement, pack workspace or enquiry.
5. Sign up a test user: confirm the email arrives, the link verifies, `profiles` and `user_roles` rows exist.
6. Create a draft, import the same local draft twice (second must be rejected by `gifts_client_draft_uidx`), upload a photo, confirm the object is only readable with a signed URL.
7. With a **test entitlement inserted by SQL** (never by the app, and never presented as a payment), publish and confirm: snapshot row, slug, `audit_logs` row, recipient route renders the snapshot, `X-Robots-Tag: noindex`, unpublish returns 404 for the recipient.
8. Submit one enquiry; confirm the `enquiries` row, the outbox row, delivery, and that a second delivery attempt does nothing.
9. Remove the test users and rows. Set `NEXT_PUBLIC_DATABASE_ENABLED` and friends to `true` only after all of the above pass.

## 8. Rules that must keep holding

- RLS on every table; no anonymous `select` on `gifts`.
- Owners cannot write `slug`, `published_at`, `entitlement_id`, `published_version_id`; only the server publishes.
- `orders`, `payment_events`, `entitlements`, `order_items`, `enquiries`, `notification_outbox`, `audit_logs` are server-write only.
- The service-role key exists only in server environment variables.
- Do not run destructive SQL without owner approval. Do not touch any project other than the verified GiftInATap one.
