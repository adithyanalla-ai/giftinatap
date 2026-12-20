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
