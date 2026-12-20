# Launch checklist and owner decisions

## Owner decisions still needed (the code invents none of these)
- Business name/registration details, support email/phone/hours, grievance contact (`NEXT_PUBLIC_*` policy variables / `src/lib/site-config.ts`).
- Prices per template, any discounts, taxes/GST handling.
- Refund and cancellation terms and periods; content-report handling and response time; data retention and deletion timelines.
- Privacy policy and terms review by a qualified person (the pages are factual drafts marked for owner review).
- How long a published gift stays live; whether creators can edit after publishing.
- Which experiences are available at launch (all 12 are built).

## Technical steps
1. Supabase: follow `docs/supabase-setup.md`.
2. Razorpay test mode: `docs/razorpay-setup.md`; then live.
3. Set env vars in Vercel (never `DEMO_FIXTURES`).
4. Implement the three adapters and the admin session check.
5. Run `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm test` against the production build.
6. Real-device checks (iOS Safari, Android Chrome): only emulation has been done.
7. Measure Core Web Vitals on the deployed site under throttling (local numbers in the delivery report are unthrottled).
8. Add monitoring/error reporting and rate limiting.

## Test commands
`npm run test:unit`; with a production build running (`DEMO_FIXTURES=true next start -p 3100` and `next start -p 3101`): `node tests/e2e.js`, `node tests/e2e-v3.js`, `node tests/e2e-launch.js` (needs global Playwright, `NODE_PATH=$(npm root -g)`).

## Local development
`npm install`, `npm run dev`. Without any env vars every integration shows its honest unavailable state; `/demo/*` and `/admin/*` work in development.

## Storefront / packs / enquiries
- [ ] Owner confirms tax treatment and pack prices.
- [ ] Live Formspree delivery verified once with a labelled test (not yet done).
- [ ] Migration 0002 reviewed and applied; Supabase repository + outbox implemented.
- [ ] Razorpay order + webhook + entitlement creation implemented.
- [ ] Retention period and contact details decided and added to the privacy page.
