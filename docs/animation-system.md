# Animation and scroll system

**Engine**: one passive scroll listener (`src/components/scroll/bus.ts`) writes `--p` (view progress 0..1) and `--r` (reveal 0..1) onto registered elements; everything else is CSS reading those variables, so scrolling causes no React renders. It measures the element's own window, so iframe previews (Quick Preview, studio) work. Native scrolling is never intercepted (no scroll hijacking, no pinned scroll locks).

**Primitives** (`src/components/scroll`, `globals.css`):
| Primitive | Effect |
|---|---|
| `ScrollScene` | registers a region |
| `Depth` (`.depth`) | layered parallax, drifts against scroll |
| `MaskReveal` (`.mask-*`, `.mask-zoom`) | masked reveal with settling zoom (photographs) |
| `Unveil` | word-by-word text reveal |
| `StoryRibbon` | progress ribbon |
| `.cam-push` / `.cam-soft` | camera push-in / gentle zoom through a scene (homepage Romantic world panorama, Memory book, Birthday stage) |

**Used on**: 11 of the 12 templates (Little Memories is a page-turning book, driven by its own state) and the homepage worlds (Romantic camera push, Wedding doors depth, Memory and Birthday stage zoom).

**Why not GSAP/ScrollTrigger**: the CSS-variable engine gives parallax, reveals, camera zoom and photo reveals with no extra JavaScript or per-frame work, and reduced motion is one CSS rule. GSAP would add about 30 KB for timeline pinning we have deliberately avoided. Add it only if a scene genuinely needs sequenced timelines.

**Reduced motion**: `.depth`, `.mask-*`, `.cam-*`, `.unveil-word` fall back to the finished static state; characters keep working with a controlled step; every gate has a skip control; hero and envelope replay.

**Characters**: `Character` supports pose frames, sprite sheets, images and video. The art shipped is static; poses are cross-faded (0.16 s) and there is no animated character file. Nothing claims otherwise.

**Card previews**: each homepage card plays a flip-book of the real tap (`public/previews/<slug>-tap.webp`, captured by `scripts/capture-taps.js`, converted by `scripts/convert-taps.py`) and then the real scrolling film. Only one card plays at a time, playback stops when the card leaves the viewport and nothing loads until a card is played.
