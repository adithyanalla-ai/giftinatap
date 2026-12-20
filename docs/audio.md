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
