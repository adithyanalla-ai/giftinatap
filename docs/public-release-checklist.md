# Public release checklist, v5

## Done and verified in this branch
- [x] `tsc`, `eslint` (0 errors), unit tests (25 pass), production build.
- [x] All 6 e2e suites pass locally (mock Formspree only).
- [x] Character-overlap audit: no overlaps at 375 / 768 / 1440 for all 12 templates.
- [x] Wheel-scroll test: every template scrolls in full desktop, full mobile and studio-iframe modes (Little Memories is a one-screen page by design).
- [x] Film strips inspected for the rebuilt openings (see PR).

## Not verified / needs the owner
- [ ] **Supabase**: no GiftInATap project was found on the connected account (the only project belongs to a different product). Migrations `0001` and `0002` are un-applied and un-audited. Owner must create or name the project and authorise applying migrations; RLS, signed media, admin, outbox then need live tests.
- [ ] **Formspree**: tested against a mock provider only. A live delivery test needs the owner's explicit approval; live email delivery is NOT verified.
- [ ] **Razorpay**: deferred, see handoff doc.
- [ ] Real-device tests (iOS Safari, Android Chrome), camera permission flows on real devices.
- [ ] Field Core Web Vitals (not claimable from local runs). Lab numbers are in the PR.
- [ ] Legal text, business address and support contacts: owner decision; none invented.
- [ ] Vercel: the earlier 404 on the old deployment is unresolved (check Root Directory / Next.js preset). Verify the PR preview before merging.
