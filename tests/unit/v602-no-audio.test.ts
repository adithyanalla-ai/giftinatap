/** V6.0.1 (complete audio removal): the application must contain no audio engine, no sound effects and no audio controls. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";

const SRC = execSync("git ls-files src", { encoding: "utf8" }).split("\n").filter((f) => /\.(ts|tsx|css)$/.test(f));
const text = (f: string) => readFileSync(f, "utf8");
const UI = SRC.filter((f) => /^src\/(components|app|templates)\//.test(f));

test("the audio engine and its controls are deleted", () => {
  for (const f of ["src/lib/sound.ts", "src/components/ui/AudioControls.tsx", "src/components/ui/SoundToggle.tsx", "src/components/media/VoiceRecorder.tsx"]) assert.equal(existsSync(f), false, f);
  assert.deepEqual(SRC.filter((f) => /lib\/sound/.test(text(f))), []);
});

test("no source file creates audio: no Web Audio, no HTMLAudio, no audio element, no oscillator, no decode", () => {
  const bad = SRC.filter((f) => /AudioContext|webkitAudioContext|OfflineAudioContext|createOscillator|createBufferSource|decodeAudioData|createMediaElementSource|new Audio\(|createElement\(["']audio["']\)|<audio[\s>]|speechSynthesis|SpeechSynthesisUtterance|navigator\.vibrate/.test(text(f)));
  assert.deepEqual(bad, []);
});

test("no sound-effect helpers, sound preferences, or audio diagnostics remain", () => {
  const bad = SRC.filter((f) => /\bsfx\(|\bchime\(|\bwhoosh\(|enableSound|disableSound|disposeAudio|soundStatus|useAudioState|__giatAudio|giat:sound|giat:volume|giat:music|useSound\b|SoundProvider|AudioProvider/.test(text(f)));
  assert.deepEqual(bad, []);
});

test("no speaker, mute, unmute, volume, enable-sound or audio-permission UI exists", () => {
  const bad = UI.filter((f) => /data-testid="(bar-sound|nav-sound|studio-sound|music-toggle|volume)"|Enable sound|Sound effects|Effects on|Effects off|aria-label="(Sound|Mute|Unmute|Volume)|>\s*(Mute|Unmute)\s*<|Turn sound|Preview sound|Sound blocked/i.test(text(f)));
  assert.deepEqual(bad, []);
});

test("customer video is muted, has no controls that could unmute, and the viewer says so", () => {
  const t = text("src/components/media/MediaPlayer.tsx");
  assert.match(t, /muted/); assert.match(t, /onVolumeChange/);
  assert.doesNotMatch(t, /<video[^>]*\bcontrols\b/);
  assert.match(t, /Plays without sound/);
});

test("marketing and legal copy makes no sound-effect claim", () => {
  const files = SRC.filter((f) => /^src\/(app|lib\/templates|components\/home|components\/marketing)/.test(f));
  const bad = files.filter((f) => /sound effects?|short sounds?|ambient sound|sound on|with sound|soundtrack|background music|audio personali/i.test(text(f))); 
  assert.deepEqual(bad, []);
});

test("the header has no speaker control", () => {
  const nav = text("src/components/home/Nav.tsx");
  assert.doesNotMatch(nav, /Sound|speaker|mute/i);
});
