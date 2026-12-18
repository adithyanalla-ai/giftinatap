# Optional audio

Sound is **muted by default**; the nav toggle (`SoundToggle`) enables it for the session only.
All sounds are synthesised in the browser with the Web Audio API (`src/lib/sound.ts`): chimes for wishes,
lanterns and the gift, a low filtered whoosh for the wedding doors and a short paper sweep for the envelope.
No audio files ship with the app, so there is nothing to license.

If recorded audio is wanted later (real door creak, paper foley, a music bed), supply original or properly
licensed files and add them behind the same `soundOn()` check. Until then no recorded audio is claimed.
