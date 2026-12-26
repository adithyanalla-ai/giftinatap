# Tap For Surprise

> Formerly GiftInATap. The brand changed in V5.6; internal identifiers (npm package, Supabase project, storage keys) keep the old name on purpose. See `docs/v5.6-tap-for-surprise-rebrand.md`.

*A little tap. A big surprise.* Personalised interactive gift websites. Built with Next.js 15 (App Router), React 19, TypeScript, Tailwind v4 and Motion.

## Run

```bash
npm install
npm run dev          # http://localhost:3000
npm run lint && npm run typecheck && npm run build
```

## What is here

| Route | Purpose |
| --- | --- |
| `/` | Homepage: gift-box hero, occasions, collection (search + filter), four "worlds", how it works, final envelope, footer |
| `/preview/[slug]` | Six working sample sites: `birthday-wonderland`, `royal-vows`, `sacred-beginnings`, `secret-celebration`, `under-the-stars`, `little-memories` |
| `/preview/[slug]?draft=1` | Full-screen preview of the visitor's own saved draft |
| `/create/[id]` | Editor generated from each template's field list, with live preview (mobile/desktop), validation, photo slots, Save draft and Reset |

All six samples and every draft are rendered by one component, `src/templates/TemplateRenderer.tsx`, from a single `GiftContent` object. That is the seam where published gifts will plug in.

## Honest by design

- Drafts are saved on the device only: text in `localStorage` (`giat:draft:v1:<id>`), photos as resized WebP blobs in IndexedDB. Nothing is uploaded.
- Publishing, cloud save, payment and RSVP are **not enabled**. `src/lib/publishing.ts` exposes a `PublishingService` whose methods throw `NotConfiguredError`; the UI shows a disabled button and an explanation. Nothing ever fakes success.
- Sample names, dates, venues and messages are fictional. Photo areas are labelled placeholders. No prices, testimonials, statistics or contact details are invented.
- Contact details in the footer come from environment variables (see `.env.example`) and are hidden when empty.

## Adding the backend later

Implement `PublishingService` (Supabase auth/database, object storage for photos, Razorpay for payment, a signed publish route), set `NEXT_PUBLIC_PUBLISHING_ENABLED=true`, and serve published content through `TemplateRenderer`. Keep all secrets in server-only environment variables.

## Assets

Originals are in `assets-source/`. Web-ready WebP files with 320/640/960 px variants are in `public/assets/`; balloons and decorative elements cropped from the sheets are in `public/assets/sprites/` (transparency preserved, near-invisible edge pixels cleaned). Asset metadata and alt text: `src/lib/assets.ts`.

## Accessibility and performance

Semantic landmarks, skip link, keyboard-operable gift box, occasions, balloons (with a button alternative), lanterns and envelope, `prefers-reduced-motion` support, off-screen ambient animations paused, hero image preloaded, below-fold images lazy, fonts self-hosted.

## Deploy

Push to GitHub and import into Vercel; no environment variables are required for the base site. `robots.txt` disallows `/create/`.
