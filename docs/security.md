# Security notes

Audit of the code as it stands (no backend connected):
- **Price trust**: `/api/orders` ignores client amounts; pricing is computed server-side in integer paise.
- **Payment verification**: HMAC with `timingSafeEqual`; webhook reads the raw body; idempotent by event id (design; DB-dependent).
- **Secrets**: none committed; server env is behind `server-only`; capabilities endpoint exposes names only. Keys go in Vercel env settings.
- **XSS**: React escapes all content. `dangerouslySetInnerHTML` is used for (a) the QR SVG generated from a validated URL and (b) the site's JSON-LD built from constants with `<` escaped. User content is validated (`validateContent`: length by code points, control characters rejected, https-only music URL).
- **Private photos**: stored only in the browser (IndexedDB). The planned bucket is private with per-owner policies; recipients would get time-limited signed URLs, not public paths.
- **Drafts and admin**: drafts are device-local; there is no cross-user access. `/admin` is a 404 in production until real server-side authentication exists; `/demo/*` is a 404 in production unless `DEMO_FIXTURES=true`.
- **Indexing**: editor, account, gifts, orders, admin, demo, recipient routes and `/api/` are disallowed in robots and carry `noindex`.
- **Logging**: the code logs no personal data. Keep it that way when adapters are added.
- **Passwords**: never stored client-side (verified by test); validation only (10 to 128 characters).

Not verified here: dependency vulnerabilities (run `npm audit`), real auth flows, RLS behaviour (migration not executed), webhook delivery, rate limiting (add at the edge/Supabase once live).
