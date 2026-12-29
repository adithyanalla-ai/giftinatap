# Environment variables

See `.env.example` for the full list. Rules: `NEXT_PUBLIC_*` values are visible to browsers; everything else is server-only and must be set in Vercel's server environment. Nothing here is required for the app to build or run.

| Group | Variables |
|---|---|
| Feature switches (public) | `NEXT_PUBLIC_AUTH_ENABLED`, `NEXT_PUBLIC_DATABASE_ENABLED`, `NEXT_PUBLIC_STORAGE_ENABLED`, `NEXT_PUBLIC_PAYMENTS_ENABLED`, `NEXT_PUBLIC_PUBLISHING_ENABLED` |
| Supabase | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (public); `SUPABASE_SERVICE_ROLE_KEY` (server) |
| Razorpay | `NEXT_PUBLIC_RAZORPAY_KEY_ID` (public); `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (server) |
| Tax note shown at checkout | `NEXT_PUBLIC_TAX_NOTE` (prices themselves are in `src/lib/catalog/prices.ts`) |
| Enquiry provider endpoint | `FORMSPREE_ENDPOINT` (defaults to the configured Formspree form) |
| Submission rate limit | `SUBMISSION_RATE_MAX` (default 5 per 10 min) |
| Policy text | owner-configurable copy used by `src/lib/policy.ts` |
| Admin | `ADMIN_EMAILS` (server; not enough on its own once real auth exists, the `admin` role is also required) |
| Demo | `DEMO_FIXTURES=true` enables `/demo/*`, `/admin/*` demo view and fixture gifts outside development. Never set it on a real production deployment. |

`GET /api/capabilities` reports booleans and the names of missing variables, never values.

## V5.4 additions

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_MEDIA_LIBRARY_ENABLED` | My Media and personal video/voice in gifts. Needs migration 0007 and auth, database and storage on. Default off. |
| `BUSINESS_LEGAL_NAME`, `BUSINESS_ADDRESS` | Both required before receipts are offered. Set only confirmed values. |
| `BUSINESS_TAX_ID`, `BUSINESS_TAX_NOTE`, `BUSINESS_SUPPORT_EMAIL` | Optional receipt lines; only if confirmed. |

See `docs/v5.4-integration.md`.

## V5.8 additions

See `docs/v5.8-customer-cloud-admin-operations.md` for the full table. Summary:

- `NEXT_PUBLIC_SITE_URL=https://tapforsurprise.com` — canonical origin. Since V5.8 Production sign-in, sign-up and password-reset emails point at this origin.
- `NEXT_PUBLIC_VERCEL_ENV` — set by Vercel only when "Automatically expose System Environment Variables" is on. Production auth links use the canonical origin only when it equals `production`; Preview deployments keep using their own origin so Preview sign-in still works.
- `NEXT_PUBLIC_CONTACT_EMAIL` — defaults to `connect@tapforsurprise.com`; an explicitly empty value hides the address.

## V5.9.2 additions and classification

| Variable | Scope | Safe default | Notes |
|---|---|---|---|
| `NEXT_PUBLIC_ANALYTICS_ENABLED` | Public build-time | `false` | Measurement is inert unless `true` **and** an https endpoint **and** visitor consent |
| `NEXT_PUBLIC_ANALYTICS_ENDPOINT` | Public build-time | empty | Owner-controlled https URL; never a secret |
| `NEXT_PUBLIC_POLICY_REFUND_TEXT` | Public build-time | empty | Shows the owner-approved refund text on `/refunds`; empty keeps the "owner to confirm" marker |
| `NEXT_PUBLIC_POLICY_SUPPORT_HOURS` | Public build-time | empty | Same for `/support-policy` |
| `EMAIL_ENABLED`, `EMAIL_DRY_RUN`, `EMAIL_TEST_ENABLED`, `MEDIA_CLEANUP_ENABLED` | Server | production intent: `true`, `true`, `false`, `false` | Feature flags; dry-run means nothing leaves the system |
| `CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, SMTP credentials | Server, **secret** | none | Never `NEXT_PUBLIC_`, never in chat or commits |
Preview deployments should use their own (staging) Supabase keys and `EMAIL_DRY_RUN=true`. `tests/unit/env-docs.test.ts` fails if a variable read in `src/` is missing from `.env.example`.


## V6.0 Razorpay variables (Preview vs Production)

| Variable | Preview (staging) | Production (before launch) | Production (after owner approval) |
|---|---|---|---|
| `NEXT_PUBLIC_PAYMENTS_ENABLED` | `true` only while testing | `false` | `true` |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | `rzp_test_…` | empty | `rzp_live_…` |
| `RAZORPAY_KEY_ID` | same test key id | empty | same live key id |
| `RAZORPAY_KEY_SECRET` | test secret (server only) | empty | live secret (server only) |
| `RAZORPAY_WEBHOOK_SECRET` | secret of the *test* webhook | empty | secret of the *live* webhook |
| `RAZORPAY_LIVE_ENABLED` | never | never | `true` (explicit second switch) |
| `RAZORPAY_TEST_TESTER_EMAILS` | optional | optional (lets named testers use test keys on Production) | remove |
| `NEXT_PUBLIC_PUBLISHING_ENABLED` | as needed | `false` | only after approval |

`NEXT_PUBLIC_*` values are compiled into the browser bundle at build time: change them, then redeploy. `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` must never carry the `NEXT_PUBLIC_` prefix. Do not set `RAZORPAY_API_BASE_URL` on Vercel (it exists only for local mocks). A Preview deployment that points at the production Supabase project is **not** an isolated staging environment; see `docs/v6.0-owner-checklist.md`.
