# Audio: removed entirely (V6.0.1)

**Tap For Surprise is a silent product.** The application plays no music, no sound effects, no ambient sound and no recordings, and it
offers no audio controls (no speaker icon, mute/unmute, volume, enable-sound prompt, audio settings, Add Music or Upload Audio).
Nothing in the application creates a Web Audio context, an `Audio` object or an `<audio>` element. Every animation, scene transition and
interaction runs on timers and CSS and does not wait for any audio event. Customer videos are always muted. See `docs/v6.0.1-music-removal.md`.

Everything below this line is **historical** (V5.x): it describes audio behaviour that no longer exists.

---

# Optional audio

Sound is **muted by default**; the nav toggle (`SoundToggle`) enables it for the session only.
All sounds are synthesised in the browser with the Web Audio API (`src/lib/sound.ts`): chimes for wishes,
lanterns and the gift, a low filtered whoosh for the wedding doors and a short paper sweep for the envelope.
No audio files ship with the app, so there is nothing to license.

If recorded audio is wanted later (real door creak, paper foley, a music bed), supply original or properly
licensed files and add them behind the same `soundOn()` check. Until then no recorded audio is claimed.

## Audio manager (current)
`src/lib/sound.ts` is the single manager.
- **State**: sound on/off and volume live in `sessionStorage`. Nothing plays until a visitor turns sound on with a click; an `AudioContext` is created lazily on the first sound after that (tested: zero contexts before a gesture).
- **Effects** (`sfx(name)`): `giftOpen`, `paper`, `envelope`, `door`, `chime`, `balloonPop`, `pageTurn`, `confetti`, `squeak`, `heart`. All synthesised with oscillators and filtered noise.
- **Music**: `playMusic(scene)` starts a quiet generated ambient pad (scenes `warm`, `tender`, `starry`, `bright`) with a 2 s fade in; `stopMusic(fade)` fades out and releases every node. There is no recorded music and no third-party song.
- **Cleanup**: `AudioControls` calls `disposeAudio()` on unmount (stops music, suspends the context). Turning sound off also stops music.
- **UI**: `SoundToggle` (nav) and `AudioControls` (Sound / Play music / Volume) in the full and Quick Preview.
- **Wired to**: hero gift open, wedding doors, scrapbook page turns, balloon pop, lantern release (Under the Stars and homepage), heart reveal and the final-heart confetti, envelope paper, candle wish chime.
- **Reduced motion** does not change audio; sound is already opt-in. Audio is never required to use a page.

## Corrective phase: sound root cause and design

**Root causes found.** Effects peaked at 0.04–0.08 through a 0.7 master gain (very quiet on laptop speakers); `chime()` and `whoosh()` bypassed the master volume and mute; the UI said "Sound on" before the `AudioContext` was actually `running`; and most interactions (high five, snack, hug, bouquet, lantern, seal…) were never wired to an effect.

**Now.** `src/lib/sound.ts` builds one `AudioContext` on the explicit click, resumes it there, and reports `on` only once it is `running` (otherwise `blocked` or `unsupported`, shown honestly in the UI). Graph: effects → sfx bus, music → music bus → master (volume/mute) → compressor → analyser → destination. Sound is held in memory per page, never stored, so no preview inherits stale state; only volume is kept (sessionStorage `giat:volume`). All audio is synthesised procedurally: no files, no network requests, no licensing issues. Same effect de-duplicated within 90 ms. Music (per-template scene) starts only from an explicit press. `disposeAudio()` runs when a preview unmounts.

**Diagnostics** (`window.__giatAudio`): event log, blocked count, context count, `state()`, and `level()` (RMS of the master analyser). Automated tests assert these. They show the graph carries a non-silent signal; they do not prove a speaker played it. Real audible verification needs a person with speakers.

## Photobooth ("Say cheese") privacy
Camera is opt-in per use (never on load), video only (`audio:false`), stopped right after capture and on close, Escape, tab hide, navigation and unmount. Stills are JPEG blobs; no video is stored. Sample previews keep the photo in memory only; studio mode saves via the existing local photo store only after "Save to My Gift"; recipients get a local souvenir and download. Nothing is uploaded or sent to Formspree. Fake-camera tests are not physical-device tests.

## Preview message protocol (studio ↔ iframe)
`giat:skip-intro`, `giat:sound {on}`, `giat:sound-state {status}`, `giat:photobooth-save {id, blob, caption}`, `giat:photobooth-saved {id, slot, replaced|error}`.

## Audit tools (`tests/tools/`)
`overlap-audit.js`, `click-audit.js`, `contrast-audit.js` (rendered pixels), `whitespace-audit.js`. Each exits non-zero on findings; `tests/e2e-corrective.js` runs the first three.
