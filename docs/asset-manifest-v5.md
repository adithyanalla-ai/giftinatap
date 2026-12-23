# Asset manifest, GIAT v5 (Assets 78-98)

Source PNGs live in `assets-source/v5/` (ASCII names). `scripts/build-v5-assets.py` produces `public/assets/v5/*.webp` and `manifest.json` (53 files, about 5.25 MB). Re-run with `python3 scripts/build-v5-assets.py`.

| Asset | Output | Used by | Notes |
|---|---|---|---|
| 78-87 environments | `env-{birthday,royal-vows,sacred,secret,stars,memory,proposal,favourite,partners,little-birthday}-{720,1080,1448}.webp` | all 12 templates (Env 85 serves My Favourite Human and, desaturated, Sorry) | responsive `srcSet`, decorative, `pointer-events:none` |
| 88 lantern | `lantern.webp` 560x704 | Under the Stars | one image per interactive lantern |
| 89 flowers | `flowers-fg.webp` 1448x647 | Under the Stars foreground | independent layer |
| 90 garlands | `garlands.webp` 900x1082 | Sacred Beginnings | decorative side garlands (desktop) |
| 91A / 91B lamp, flame | `lamp.webp` 640x459, `flame.webp` 287x869 | DiyaLighting | flame is scaled to about 36% of lamp width and seated on the measured wick tip; the manifest's original `placement` field is NOT used (it assumed equal scale) |
| 92 key | `key.webp` | Secret Celebration | travels to the lock, turns |
| 93A/B/C chest | `chest-base`, `chest-lid`, `chest-glow` (shared canvas) | Secret Celebration, Reasons You're Special | lid registered to the base by hinge-tab spacing (scale 0.8835); hinge at 9.6% of height |
| 94A/B scrapbook | `scrapbook-closed` 1100x793, `scrapbook-open` 1423x724 | Our Little Memories | page rectangles measured from the open art |
| 94C | not emitted | n/a | byte-identical to 94B (md5 c4df948d) |
| 94D paper curl | `paper-curl.webp` | **not yet used** | the page turn uses a CSS leaf with a shading gradient instead |
| 95 Polaroid | `polaroid.webp` 900x856 | shared `PolaroidFrame` | haze (alpha < 40) cleared; aperture L 13.24 / T 11.06 / W 73.44 / H 71.17 % |
| 96A-F hearts | `heart-{a..f}.webp` | Reasons You're Special | one shared crop; colours rose, ivory, plum, peach, lavender, gold |
| 97A/B curtains | `curtain-{left,right}.webp` 540x1426 | Little Birthday Surprise | right panel was about 1.9x wider; scaled to 97A's height and cropped to 97A's width |
| 98 stationery | `stationery-{720,1086}.webp` | `StationeryLetter` (final letter of every template that has one) | used as top and bottom halves so long text can never stretch the art |
