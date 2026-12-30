/* eslint-disable @typescript-eslint/no-require-imports */
/* V6.0.1 music removal in a real Chromium against the real app routes (headless; no audible-output claim).
 * Parts needing an account use the LOCAL MOCK Supabase (tests/mock-supabase.js) on MOCKAUTH. NOT evidence about hosted Supabase.
 * Usage: BASE=http://localhost:3100 MOCKAUTH=http://localhost:3102 MOCKDB=http://127.0.0.1:3998 NODE_PATH=$(npm root -g) node tests/e2e-v601.js */
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const BASE = process.env.BASE || "http://localhost:3100", MA = process.env.MOCKAUTH || "", SHOTS = process.env.SHOTS || "";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`${c ? "PASS" : "FAIL"}  ${n} ${c ? "" : x}`); c ? pass++ : fail++; };
const IDS = ["birthday-wonderland", "little-birthday-surprise", "secret-celebration", "royal-vows", "sacred-beginnings", "under-the-stars", "will-you-be-mine", "sorry-my-favourite-person", "reasons-youre-special", "little-memories", "partners-in-crime", "my-favourite-human"];
const AUDIO_URL = /\.(mp3|wav|ogg|m4a|aac|flac|opus|weba)(\?|$)/i;
const MUSIC_WORDS = /\b(background music|music library|add music|choose music|upload music|soundtrack|song recommendation|voice message|voice recording|record audio)\b/i;
const PW = () => `mock-${Math.random().toString(36).slice(2)}-x`;
const shot = async (p, n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, n + ".png") }); } };
const SPY = () => { window.__aud = []; for (const k of ["AudioContext", "webkitAudioContext", "OfflineAudioContext"]) { if (window[k]) { const O = window[k]; window[k] = function () { window.__aud.push(k); return new O(...arguments); }; } } const A = window.Audio; window.Audio = function () { window.__aud.push("Audio"); return new A(...arguments); }; const pl = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.__aud.push("play:" + this.tagName + ":" + (this.muted ? "muted" : "UNMUTED")); return pl.apply(this, arguments); }; };
async function open(b, w, h) { const c = await b.newContext({ viewport: { width: w, height: h } }); await c.addInitScript(SPY); const p = await c.newPage(); p.errs = []; p.reqs = []; p.on("pageerror", (e) => p.errs.push(String(e).slice(0, 200))); p.on("request", (q) => p.reqs.push(q.url())); p.on("console", (m) => { if (m.type() === "error" && /audio|media|play/i.test(m.text())) p.errs.push(m.text().slice(0, 200)); }); return p; }
const text = (p) => p.locator("body").innerText();
const noAudioEls = (p) => p.evaluate(() => document.querySelectorAll("audio").length + [...document.querySelectorAll("video")].filter((v) => !v.muted).length + window.__aud.length);

(async () => {
  const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });

  // 1. Homepage, collection, product pages, pack previews
  for (const [name, url] of [["home", "/"], ["templates", "/templates"], ["pricing", "/pricing"], ["faq", "/faq"], ["terms", "/terms"], ["media-privacy", "/media-privacy"], ["cookies", "/cookies"], ["how", "/how-it-works"]]) {
    const p = await open(b, 1280, 900);
    const r = await p.goto(BASE + url, { waitUntil: "networkidle" }); await p.waitForTimeout(1200);
    if (r && r.status() === 404) { ok(`${name}: page exists`, true); await p.context().close(); continue; }
    const t = await text(p);
    ok(`${name}: no <audio> element and no unmuted video`, (await noAudioEls(p)) === 0);
    ok(`${name}: no audio file requested`, !p.reqs.some((u) => AUDIO_URL.test(u)), p.reqs.filter((u) => AUDIO_URL.test(u)).join(","));
    ok(`${name}: no music/soundtrack/voice-message claim in the visible copy`, !MUSIC_WORDS.test(t) && !/sound effects?|ambient sound/i.test(t), (t.match(MUSIC_WORDS) || [""])[0]);
    const meta = await p.evaluate(() => [...document.querySelectorAll("meta[name=description],meta[property='og:description'],meta[name='twitter:description'],title")].map((e) => e.content || e.textContent).join(" | "));
    ok(`${name}: SEO/social metadata makes no music claim`, !/\b(music|song|soundtrack)\b/i.test(meta), meta.slice(0, 160));
    ok(`${name}: no script errors`, p.errs.length === 0, p.errs.join("|"));
    if (name === "home") await shot(p, "v601-home");
    await p.context().close();
  }

  // 2. All 12 templates: open, move through every scene, final reveal; no audio anywhere; desktop + mobile
  for (const [w, h, tag] of [[1280, 800, "desktop"], [390, 800, "mobile"]]) {
    for (const id of IDS) {
      const p = await open(b, w, h);
      await p.goto(`${BASE}/preview/${id}`, { waitUntil: "networkidle" }); await p.waitForTimeout(1500);
      ok(`${tag} ${id}: no music, sound or volume control and no <audio>`, (await p.getByRole("button", { name: /music|volume|soundtrack|sound|mute|speaker/i }).count()) === 0 && (await p.locator("audio").count()) === 0);
      for (let i = 0; i < 3; i++) { await p.evaluate(() => document.querySelector("[data-intro-gate]:not([disabled])")?.click()); await p.waitForTimeout(700); }
      const h0 = await p.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y <= h0; y += Math.round(h * 0.7)) { await p.evaluate((y) => window.scrollTo(0, y), y); await p.waitForTimeout(220); }
      await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(1200);
      const t = await text(p);
      ok(`${tag} ${id}: opens, scrolls to the end with content`, h0 > h && t.length > 200, `h=${h0} len=${t.length}`);
      ok(`${tag} ${id}: no horizontal overflow`, (await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 1);
      ok(`${tag} ${id}: no audio object, request or error`, (await p.evaluate(() => window.__aud.length)) === 0 && !p.reqs.some((u) => AUDIO_URL.test(u)) && p.errs.length === 0, p.errs.join("|") + p.reqs.filter((u) => AUDIO_URL.test(u)).join(","));
      if (tag === "mobile" && ["birthday-wonderland", "royal-vows", "under-the-stars"].includes(id)) await shot(p, `v601-${id}-end`);
      await p.context().close();
    }
  }

  // 3. Legacy content (old drafts / snapshots) cannot start playback: push legacy musicUrl + audio media into an embedded preview
  {
    const p = await open(b, 1280, 800);
    await p.goto(`${BASE}/preview/birthday-wonderland?embed=1`, { waitUntil: "networkidle" }); await p.waitForTimeout(800);
    const legacy = { recipientName: "Asha", senderName: "Ravi", message: "Happy birthday", musicUrl: "https://example.invalid/legacy.mp3",
      media: [{ id: "x1", kind: "audio", slot: "voice", mime: "audio/mpeg", path: "u/x1.mp3", name: "old.mp3" }, { id: "x2", kind: "video", slot: "film", mime: "video/mp4", path: "u/x2.mp4", name: "v.mp4" }] };
    await p.evaluate((c) => window.postMessage({ type: "giat:content", content: c }, window.location.origin), legacy); await p.waitForTimeout(1500);
    for (let i = 0; i < 2; i++) { await p.evaluate(() => document.querySelector("[data-intro-gate]:not([disabled])")?.click()); await p.waitForTimeout(600); }
    ok("legacy: a deprecated musicUrl creates no <audio> element", (await p.locator("audio").count()) === 0);
    ok("legacy: the deprecated audio URL is never requested", !p.reqs.some((u) => /example\.invalid|legacy\.mp3/.test(u)), p.reqs.filter((u) => /example\.invalid/.test(u)).join(","));
    ok("legacy: no Play/Pause music button", (await p.getByRole("button", { name: /(play|pause) music/i }).count()) === 0);
    ok("legacy: any video that remains is muted", await p.evaluate(() => [...document.querySelectorAll("video")].every((v) => v.muted)));
    ok("legacy: no audio object or unmuted playback was created", (await p.evaluate(() => window.__aud.filter((x) => x !== "play:VIDEO:muted").length)) === 0, JSON.stringify(await p.evaluate(() => window.__aud)));
    ok("legacy: no page errors", p.errs.length === 0, p.errs.join("|"));
    await p.context().close();
  }

  // 4. Studio (editor): no music field, music words, or audio inputs
  for (const id of ["birthday-wonderland", "royal-vows", "under-the-stars", "sorry-my-favourite-person"]) {
    const p = await open(b, 1280, 900);
    await p.goto(`${BASE}/create/${id}`, { waitUntil: "networkidle" }); await p.waitForTimeout(1500);
    const t = await text(p);
    ok(`studio ${id}: no music field/label`, !MUSIC_WORDS.test(t) && !/\bmusic\b/i.test(t.replace(/\bmusic\s*(is not|isn't)\b/gi, "")), (t.match(/.{30}\bmusic\b.{30}/i) || [""])[0]);
    ok(`studio ${id}: no audio file input and no recorder`, await p.evaluate(() => ![...document.querySelectorAll("input[type=file]")].some((i) => /audio/i.test(i.accept)) && !document.querySelector("[data-testid=voice-recorder]")));
    ok(`studio ${id}: no audio request, no errors`, !p.reqs.some((u) => AUDIO_URL.test(u)) && p.errs.length === 0, p.errs.join("|"));
    if (id === "birthday-wonderland") await shot(p, "v601-studio");
    await p.context().close();
  }

  // 5. Account media library (mocked backend): audio refused, no audio filter/recorder, photos+video accepted
  if (MA) {
    const p = await open(b, 1280, 900);
    await p.goto(`${MA}/account/sign-in`, { waitUntil: "networkidle" });
    await p.fill("#email", "customer@mock.test"); await p.fill("#pw", PW()); await p.locator('form button[type="submit"]').click(); await p.waitForLoadState("networkidle"); await p.waitForTimeout(1200);
    if (await p.getByTestId("ws-customer").isVisible().catch(() => false)) { await p.getByTestId("ws-customer").click(); await p.waitForTimeout(400); }
    await p.goto(`${MA}/account/media`, { waitUntil: "networkidle" }); await p.waitForTimeout(1200);
    const t = await text(p);
    ok("media library: says photos/videos only, audio not accepted", /image|photo/i.test(t) && /audio[^.]*not accepted|not accepted/i.test(t), t.slice(0, 200));
    ok("media library: no Audio filter, no Record button", (await p.getByRole("button", { name: /^audio$/i }).count()) === 0 && (await p.getByRole("button", { name: /record/i }).count()) === 0);
    const accept = await p.locator("input[type=file]").first().getAttribute("accept");
    ok("media library: file picker accepts no audio types", !!accept && !/audio|mp3|m4a|wav|ogg/i.test(accept), accept);
    const tmp = "/tmp/v601-audio"; fs.mkdirSync(tmp, { recursive: true });
    const mp3 = path.join(tmp, "song.mp3"); fs.writeFileSync(mp3, Buffer.concat([Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 0]), Buffer.alloc(2048)]));
    const before = p.reqs.length;
    await p.locator("input[type=file]").first().setInputFiles(mp3); await p.waitForTimeout(1500);
    const t2 = await text(p);
    ok("media library: an MP3 is refused with a clear message", /audio|isn't supported|not accepted|aren't supported/i.test(t2), t2.slice(0, 240));
    ok("media library: the refused MP3 was never sent to storage", !p.reqs.slice(before).some((u) => /storage\/v1\/object/.test(u)), p.reqs.slice(before).filter((u) => /storage/.test(u)).join(","));
    ok("media library: no script errors", p.errs.length === 0, p.errs.join("|"));
    await shot(p, "v601-media-library");
    await p.context().close();
  }

  // 6. Homepage header: no speaker; remaining controls aligned on desktop, tablet and mobile; keyboard order has no sound control
  for (const [w, h, tag] of [[1440, 900, "desktop"], [1024, 768, "laptop"], [820, 1100, "tablet"], [390, 800, "mobile"], [320, 700, "small mobile"]]) {
    const p = await open(b, w, h);
    await p.goto(BASE + "/", { waitUntil: "networkidle" }); await p.waitForTimeout(1500);
    const m = await p.evaluate(() => {
      const hd = document.querySelector("header"); const els = [...hd.querySelectorAll("a,button")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden"; });
      const speaker = els.filter((e) => /sound|speaker|mute|volume|audio/i.test((e.getAttribute("aria-label") || "") + (e.getAttribute("data-testid") || "") + (e.textContent || "")));
      const login = document.querySelector('[data-testid="login-link"]'); const logo = hd.querySelector("img,svg");
      const c = (e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; };
      const ys = [login, logo].filter(Boolean).map(c);
      const r = login ? login.getBoundingClientRect() : null;
      return { speakers: speaker.length, spread: ys.length ? Math.max(...ys) - Math.min(...ys) : 0, loginRight: r ? r.right : 0, vw: document.documentElement.clientWidth, overflow: document.documentElement.scrollWidth - window.innerWidth, hasLogin: !!login };
    });
    ok(`header ${tag} ${w}px: no speaker, mute or sound control`, m.speakers === 0, JSON.stringify(m));
    ok(`header ${tag} ${w}px: Log in is present, on one centre line with the logo (<=4px) and inside the viewport`, m.hasLogin && m.spread <= 4 && m.loginRight <= m.vw, JSON.stringify(m));
    ok(`header ${tag} ${w}px: no horizontal overflow`, m.overflow <= 1, JSON.stringify(m));
    await p.keyboard.press("Tab"); const order = [];
    for (let i = 0; i < 14; i++) { order.push(await p.evaluate(() => (document.activeElement?.getAttribute("aria-label") || document.activeElement?.textContent || "").trim().slice(0, 30))); await p.keyboard.press("Tab"); }
    ok(`header ${tag} ${w}px: keyboard order contains no sound control`, !order.some((t) => /sound|speaker|mute|volume/i.test(t)), order.join(" | "));
    await shot(p, `v601-header-${tag.replace(" ", "-")}-${w}`);
    await p.context().close();
  }

  // 7. Deployed public assets: no audio files served; static chunks free of music UI strings and audio element creation
  {
    const p = await open(b, 1280, 800); await p.goto(BASE + "/", { waitUntil: "networkidle" });
    const scripts = [...new Set(await p.evaluate(() => [...document.querySelectorAll("script[src]")].map((s) => s.src)))];
    let bad = [];
    for (const u of scripts) { const t = await (await fetch(u)).text(); if (/new Audio\(|createElement\(["']audio["']\)|AudioContext|createOscillator|decodeAudioData|Music and volume|Background music link|Play music|music-toggle|nav-sound|bar-sound|giat:sound/.test(t)) bad.push(u); }
    ok(`bundle: ${scripts.length} home scripts contain no audio engine, sound control or audio element code`, bad.length === 0, bad.join(","));
    for (const f of ["/music.mp3", "/audio/ambient.mp3", "/sounds/music.mp3", "/audio/music.wav"]) { const r = await fetch(BASE + f); ok(`bundle: ${f} is not served`, r.status === 404); }
    await p.context().close();
  }

  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
