# Architecture

Next.js 15 App Router, React 19, Tailwind v4. No database, auth or payment provider is connected; every integration sits behind a seam that answers honestly when unconfigured.

## Layers
- **Registry** `src/lib/templates/registry.ts`: 12 templates (`TEMPLATES`), 9 occasions (`OCCASIONS`), sample content, editable fields. Adding a template = a registry entry + a component in `src/templates/`.
- **Renderer** `TemplateRenderer` renders the same component for sample preview, studio live preview, full preview, Quick Preview (iframe `?embed=1`) and the recipient route `/g/[slug]`. Editing chrome is added by the page, never the template.
- **Scroll engine** `src/components/scroll`: `bus.ts` writes `--p`/`--r` CSS variables per registered element; `ScrollScene`, `MaskReveal`, `Depth`, `Unveil`, `StoryRibbon` are CSS-driven (no per-frame React renders). Native scrolling is preserved; there are no scroll traps. GSAP is deliberately not used: the CSS-variable engine covers parallax, reveals and pinned scenes with less JS, and everything is removed on unmount. Add GSAP only if a scene needs timeline sequencing the CSS cannot express.
- **Characters** `src/lib/characters.ts`, `src/components/character/Character.tsx`: static, pose frames or sprite sheets, with fallbacks (`onError` hides the figure), reduced-motion aware.
- **Audio** `src/lib/sound.ts` (see `docs/audio.md`).
- **Integration seams** (`src/lib`): `config.ts` (capabilities), `server/env.ts`, `pricing.ts`, `auth.ts`, `gifts/repository.ts`, `gifts/publish-machine.ts`, `server/payments.ts`, `storage/photo-store.ts`, `share.ts`, `policy.ts`.

## Capability states
`publicCapabilities()` / `serverCapabilities()` report auth, database, storage, payments, publishing. A flag is true only when its keys AND its `NEXT_PUBLIC_*_ENABLED=true` switch are present. Unconfigured means honest 503s and visible "not available yet" copy, never fake success.

## Route map
Public: `/`, `/preview/[slug]`, `/privacy`, `/terms`, `/refunds`, `/contact`, `/report`, `/data-deletion`. Private (noindex): `/create`, `/create/[id]`, `/create/[id]/publish`, `/gifts`, `/gifts/[id]`, `/orders`, `/account/*`, `/g/[slug]`. Protected: `/admin/*` (404 in production), `/demo/*` (404 in production unless `DEMO_FIXTURES=true`). API: `/api/capabilities`, `/api/orders`, `/api/payments/verify`, `/api/webhooks/razorpay`, `/api/gifts`.

## Customer journey
Explore (home) -> Quick Preview / full preview -> Studio (guided steps, autosave) -> My gifts -> Publish (check, then confirm; needs backend) -> Checkout (needs Razorpay) -> Share (only on a server-confirmed URL) -> Recipient `/g/[slug]`.

## Local drafts (`src/lib/storage/drafts.ts`)
Index `giat:drafts:v2` in localStorage, bodies `giat:draft:v2:<id>`, photo blobs in IndexedDB keyed `<draftId>:<slotId>` (compressed to WebP, max 1600 px). Legacy v1 drafts migrate once. Drafts live on one device and are never claimed to sync. Studio URL: `/create/<template>?d=<draftId>`; `?new=1` forces a fresh draft.

## Recipient route
`/g/[slug]` is server-rendered, `force-dynamic`, noindex. It asks `serverRepository().getRecipientGift(slug)`. Unconfigured it shows "unavailable" (`data-gift-state`). Fixture slugs (`fixturepub0001`, `fixtureoff0001`, `fixturedel0001`, `fixtureexp0001`) resolve only when `fixturesAllowed()`. Unpublished, deleted and expired gifts are never rendered. Open Graph data is generic and contains no private text or photos.

## Publishing
Pure reducer `publish-machine.ts`: only `SERVER_CONFIRMED` from `publishing` produces "published"; a client-side payment callback can only move to "verifying". The UI cannot show a share link without a confirmed URL (`isShareableUrl`).
