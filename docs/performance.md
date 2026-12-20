# Performance (lab measurements)

Measured with `scripts/measure-perf.js` against the production build served locally
(`next start`), headless Chromium via Playwright. The raw numbers for the final build are below.

## Conditions and limits

- **Lab only.** localhost, one machine, no CDN. These are not field data; no INP/field metrics exist yet.
- `desktop`: 1440x900, no throttling. `mobile4x`: 390x844 touch emulation, 4x CPU slowdown, 1.6 Mbps down / 150 ms latency.
- `cold` = cache disabled; `warm` = second load in the same context. `kb` = encoded bytes transferred.
- The LCP element on the preview routes can be the server-rendered sample text, not the hero image (the SSR sample fallback paints before JS). The largest image (envelope/hero art) finishes later than LCP indicates, so treat LCP as "first meaningful content", not "all art loaded".
- No physical devices were used. Real mid-range phones on real networks will be slower than this emulation.
- The Vercel preview is behind login protection and was not measured; production numbers need a separate run after deploy.

## Final build results

| Profile | Route | Cache | LCP ms | CLS | TBT ms | KB |
|---|---|---|---|---|---|---|
| desktop | / | cold | 208 | 0 | 5 | 1551 |
| desktop | / | warm | 152 | 0 | 0 | 2 |
| desktop | /preview/royal-vows | cold | 52 | 0 | 0 | 399 |
| desktop | /preview/under-the-stars | cold | 56 | 0.0001 | 0 | 469 |
| desktop | /studio | cold | 72 | 0 | 0 | 331 |
| desktop | /gifts | cold | 32 | 0.0004 | 0 | 365 |
| mobile4x | / | cold | 1296 | 0 | 148 | 1252 |
| mobile4x | / | warm | 316 | 0 | 0 | 2 |
| mobile4x | /preview/royal-vows | cold | 928 | 0 | 34 | 395 |
| mobile4x | /preview/under-the-stars | cold | 1464 | 0.0002 | 33 | 427 |
| mobile4x | /studio | cold | 1084 | 0 | 32 | 331 |
| mobile4x | /gifts | cold | 1088 | 0.0069 | 36 | 364 |

Warm loads on all routes: LCP 28-316 ms, TBT 0.

## Build output

Home route 71.8 kB, 194 kB first load; shared JS 103 kB.

## Earlier findings still true

- Earlier lab runs (before the SSR sample fallback and envelope `priority`) saw royal-vows cold LCP of 2.9 s on the throttled mobile profile; the fallback removes that.
- Interaction latency in lab (click to next frame) was <= 56 ms on the throttled profile; this is not INP.
- The studio live preview iframe re-requests the same chunks (about 18 duplicate requests, cache-served). Possible later optimisation.
- Animations are CSS transform/opacity driven; the scroll engine sets two CSS variables per scroll frame with no React re-renders.

## Storefront update (lab, local production build, Chromium, throttled "mobile4x" profile)
Homepage cold: LCP 216 ms desktop, 1632 ms throttled mobile (1.9 MB transferred on desktop cold), CLS 0, 12 thumbnails lazy-loaded below the first row (first three prioritised). Warm repeat ~0.35 s. Pack pages and gifts dashboard: CLS <= 0.006. Lab numbers only; no real-device or field data. Columns as printed by `scripts/measure-perf.js`.
