# Supabase setup (not yet done)

Nothing below has been executed. The app builds and runs with no Supabase credentials.

1. Create a project (region close to your users). Note the project URL, anon key and service-role key.
2. In the SQL editor (or `supabase db push`) apply `supabase/migrations/0001_init.sql`. It creates enums, `profiles`, `user_roles` (+ `has_role()`), `templates` (seeded with the 12 ids), `gifts`, `gift_media`, `orders`, `payment_events`, `responses`, RLS on every table, a private `gift-media` bucket with per-owner folder policies, and triggers.
3. Auth: enable email sign-up and set Site URL and redirect URLs (`/account/reset-password`, `/account/verify-email`). Require email confirmation.
4. Make yourself an admin by inserting your auth user id into `user_roles` with role `admin` (SQL editor only; there is no client path to do this).
5. Set env vars (see `docs/environment.md`): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server only), then `NEXT_PUBLIC_AUTH_ENABLED=true`, `NEXT_PUBLIC_DATABASE_ENABLED=true`, `NEXT_PUBLIC_STORAGE_ENABLED=true`.
6. Implement the adapters behind the existing seams (the contracts are fixed by tests):
   - `AuthService` in `src/lib/auth.ts` (replace the unavailable stub).
   - `GiftRepository` in `src/lib/gifts/repository.ts` (`serverRepository()` should return a Supabase-backed repo using the service role on the server only).
   - `PhotoStore` in `src/lib/storage/photo-store.ts` (`cloudPhotoStore`: signed uploads into `gift-media/<user-id>/...`).
   - Replace the 503 in `src/app/api/gifts/route.ts` with a real insert that only the server can mark `published`.
7. Replace the admin gate in `src/lib/server/admin.ts` with a session check that requires `has_role(uid,'admin')`; keep "denied" as the default.
8. Run the unit tests and `tests/e2e-launch.js`; add tests that use a test project, never production data.

Security rules to keep: RLS stays on; no anonymous `select` on `gifts`; owners cannot self-publish; `orders` and `payment_events` are server-write only; the service-role key never reaches the browser.
