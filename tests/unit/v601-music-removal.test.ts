/* V6.0.1: music and audio removal. Source-level and pure-function assertions; the browser behaviour is covered by tests/e2e-v601.js. */
import test from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { sanitizeGiftContent, hasRemovedAudio, MUSIC_ENABLED, AUDIO_ATTACHMENTS_ENABLED, VIDEO_SOUND_ENABLED } from "../../src/lib/media/policy";
import { KIND_LIMITS, kindOfMime, candidateMime } from "../../src/lib/media/limits";
import { validateMediaFile } from "../../src/lib/media/sniff";
import { TEMPLATES, cloneSample } from "../../src/lib/templates/registry";
import { toCloudContent } from "../../src/lib/cloud/gifts";
import { stripSrc } from "../../src/lib/storage/drafts";
import { validateContent } from "../../src/lib/gifts/validate";
import { chaptersFor } from "../../src/lib/media/chapters";
import type { GiftContent } from "../../src/lib/templates/types";

const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? (n === "node_modules" || n === ".next" || n === ".git" ? [] : walk(p)) : [p]; });
const SRC = walk("src").filter((f) => /\.(ts|tsx|css)$/.test(f));
const text = (f: string) => readFileSync(f, "utf8");
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

test("the policy switches are constants that are off", () => {
  assert.equal(MUSIC_ENABLED, false); assert.equal(AUDIO_ATTACHMENTS_ENABLED, false); assert.equal(VIDEO_SOUND_ENABLED, false);
  assert.doesNotMatch(text("src/lib/media/policy.ts"), /process\.env/, "policy must not be switchable from the environment");
});

test("no audio file is tracked in Git or served from public/", () => {
  const tracked = execSync("git ls-files", { encoding: "utf8" }).split("\n").filter(Boolean);
  assert.deepEqual(tracked.filter((f) => /\.(mp3|wav|ogg|oga|m4a|aac|flac|opus|weba|mid|midi)$/i.test(f)), []);
  assert.deepEqual(walk("public").filter((f) => /\.(mp3|wav|ogg|oga|m4a|aac|flac|opus|weba|mid|midi)$/i.test(f)), []);
});

test("no source file creates an audio element, loads an audio file or reaches a streaming service", () => {
  const bad: string[] = [];
  for (const f of SRC) {
    const t = text(f);
    if (/<audio[\s>]/.test(t) || /new Audio\(/.test(t) || /createElement\(["']audio["']\)/.test(t)) bad.push(`${f}: audio element`);
    if (/\.(mp3|wav|ogg|m4a)["'`)]/i.test(t) && !/policy\.ts|limits\.ts|sniff\.ts/.test(f)) bad.push(`${f}: audio file reference`);
    if (/(youtube\.com|youtu\.be|spotify\.com|soundcloud\.com|deezer\.com|music\.apple\.com)/i.test(t)) bad.push(`${f}: streaming service`);
    if (/musicUrl/.test(t) && !/policy\.ts/.test(f)) bad.push(`${f}: musicUrl`);
    if (/(playMusic|stopMusic|musicPlaying|musicBus|music-toggle)/.test(t)) bad.push(`${f}: music API`);
  }
  assert.deepEqual(bad, []);
});

test("the sound module exposes effects only: no music, no volume control", () => {
  const t = text("src/lib/sound.ts");
  for (const name of ["playMusic", "stopMusic", "musicPlaying", "musicScene", "sceneFor", "setVolume", "setPersonalMediaActive"]) assert.doesNotMatch(t, new RegExp(`export (async )?function ${name}\\b`), name);
  assert.match(t, /export (async )?function enableSound/); assert.match(t, /export function sfx/);
  assert.doesNotMatch(t, /fetch\(|XMLHttpRequest|decodeAudioData|createMediaElementSource|new Audio/, "effects are synthesised, never loaded");
});

test("music and volume controls are absent from every component", () => {
  for (const f of SRC.filter((x) => (x.startsWith("src/components") || x.startsWith("src/app") || x.startsWith("src/templates")) && x !== "src/app/terms/page.tsx")) { // the terms page states that music is NOT offered
    const t = text(f);
    assert.doesNotMatch(t, /Play music|Pause music|Background music|Music and volume|Choose music|Add music|Upload music|Music library|data-testid="volume"|aria-label="Volume"/i, f);
  }
});

test("customer-facing copy makes no music, song or soundtrack claim", () => {
  const claim = /(background music|add (a |your )?(favourite |favorite )?(song|music)|choose (a )?(song|music)|personali[sz]ed songs?|custom soundtracks?|music[- ]powered|song selection|upload (your )?(music|songs?)|favourite song)/i;
  const hits: string[] = [];
  for (const f of SRC.filter((x) => /(app|components|lib\/(templates|catalog|seo|site|config)).*\.(tsx?|ts)$/.test(x))) if (f !== "src/app/terms/page.tsx" && claim.test(text(f))) hits.push(f); // terms: "does not offer background music"
  assert.match(text("src/app/terms/page.tsx"), /does not offer background music or audio uploads/);
  assert.deepEqual(hits, []);
});

test("sanitizeGiftContent removes the music field and audio attachments, keeps video, and does not mutate its input", () => {
  const input = { recipientName: "R", musicUrl: "https://x.test/a.mp3", media: [{ id: "a", assetId: U(1), kind: "audio", chapter: "c", title: "t" }, { id: "b", assetId: U(2), kind: "video", chapter: "wish", title: "v" }] };
  const snapshot = JSON.stringify(input);
  const out = sanitizeGiftContent(input as unknown as GiftContent) as unknown as Record<string, unknown> & { media?: { kind: string }[] };
  assert.equal(JSON.stringify(input), snapshot);
  assert.equal("musicUrl" in out, false);
  assert.deepEqual(out.media?.map((m) => m.kind), ["video"]);
  const onlyAudio = sanitizeGiftContent({ media: [{ kind: "audio" }], musicUrl: "" } as unknown as GiftContent) as unknown as Record<string, unknown>;
  assert.equal("media" in onlyAudio, false);
  assert.equal(hasRemovedAudio(input), true); assert.equal(hasRemovedAudio({ recipientName: "x" }), false); assert.equal(hasRemovedAudio(null), false);
  assert.equal(sanitizeGiftContent({ media: [{ id: "x" }] } as unknown as GiftContent) && ("media" in (sanitizeGiftContent({ media: [{ id: "x" }] } as unknown as GiftContent) as object)), false, "an attachment with no kind is dropped too");
});

test("an old draft cannot bring music back through any save path", () => {
  const old = { ...cloneSample(TEMPLATES[0]!), musicUrl: "https://x.test/a.mp3", media: [{ id: "a", assetId: U(1), kind: "audio", chapter: "wish", title: "t" }] } as unknown as GiftContent;
  for (const out of [toCloudContent(old), stripSrc(old)] as unknown as Record<string, unknown>[]) { assert.equal("musicUrl" in out, false); assert.equal(out.media === undefined || (out.media as unknown[]).length === 0, true); }
});

test("no validator accepts a music field", () => {
  const meta = TEMPLATES[0]!; const c = cloneSample(meta) as unknown as Record<string, unknown>;
  c.musicUrl = "https://x.test/a.mp3";
  assert.equal((validateContent(meta, c as unknown as GiftContent) as Record<string, unknown>).musicUrl, undefined);
});

test("audio is refused at every layer of the upload rules", () => {
  assert.equal((KIND_LIMITS as Record<string, unknown>).audio, undefined);
  for (const m of ["audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/wav", "audio/webm", "audio/ogg"]) assert.equal(kindOfMime(m), null, m);
  assert.equal(kindOfMime("video/mp4"), "video"); assert.equal(kindOfMime("image/webp"), "image");
  for (const n of ["song.mp3", "voice.m4a", "clip.wav", "tune.ogg"]) assert.equal(kindOfMime(candidateMime(n, "")), null, n);
  const head = new Uint8Array([0xff, 0xfb, 0x90, 0x00, 0, 0, 0, 0]);
  const v = validateMediaFile({ declaredMime: "audio/mpeg", bytes: 1000, head }); assert.equal(v.ok, false);
  const m4a = validateMediaFile({ declaredMime: "audio/mp4", bytes: 1000, head: new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20]) }); assert.equal(m4a.ok, false);
});

test("no template offers an audio or voice moment, and the audio-only ones offer none", () => {
  for (const t of TEMPLATES) for (const ch of chaptersFor(t.id)) assert.deepEqual([...ch.kinds], ["video"], `${t.id}/${ch.id}`);
});

test("customer videos always play muted with no unmute or volume control", () => {
  const t = text("src/components/media/MediaPlayer.tsx");
  assert.match(t, /<video[^>]*\bmuted\b/); assert.doesNotMatch(t, /aria-label="Unmute"|aria-label="Volume"|<audio/);
  assert.match(t, /onVolumeChange:[^\n]*muted = true/, "an attempt to unmute is reverted");
  assert.match(text("src/components/media/PersonalMedia.tsx"), /kind === "video"/);
});

test("the preview and recipient views render no audio and sanitise content first", () => {
  assert.match(text("src/components/gifts/RecipientView.tsx"), /sanitizeGiftContent/);
  assert.match(text("src/app/preview/[slug]/PreviewClient.tsx"), /sanitizeGiftContent/);
  assert.match(text("src/lib/server/supabase-repository.ts"), /sanitizeGiftContent/);
  assert.match(text("src/app/api/gifts/[id]/publish/route.ts"), /sanitizeGiftContent/);
});

test("the media verify route rejects any non-image, non-video row", () => {
  const t = text("src/app/api/media/[id]/verify/route.ts");
  assert.match(t, /row\.kind !== "image" && row\.kind !== "video"/);
});

test("Razorpay code is untouched by V6.0.1", () => {
  const changed = execSync("git diff --name-only 56fb5b3 HEAD", { encoding: "utf8" }).split("\n").filter(Boolean);
  const pay = changed.filter((f) => /^src\/(lib\/server\/(razorpay|commerce|pay-context|receipt)|app\/api\/(orders|payments|webhooks|cron|admin\/payments))/.test(f) || /0012_razorpay/.test(f) || /^src\/components\/commerce\/(Checkout|usePurchase)/.test(f) || /^src\/lib\/commerce\//.test(f));
  assert.deepEqual(pay, []);
});

test("no user-facing message invites MP3, M4A, WAV or audio uploads", () => {
  const hits = SRC.filter((f) => /(use|accepts?|upload)[^"`\n]{0,80}\b(MP3|M4A|WAV)\b/i.test(text(f)) || /,\s*or MP3/i.test(text(f)));
  assert.deepEqual(hits, []);
});
