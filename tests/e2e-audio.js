/* eslint-disable @typescript-eslint/no-require-imports */
/** V6.0.1 silence sweep across all 12 templates (headless Chrome).
 *  All audio was removed. The page is instrumented to count any AudioContext, Audio object, media play() or speech call: all must be 0.
 *  It does NOT prove a loudspeaker was silent on a physical device.
 *  Usage: BASE=http://localhost:3100 NODE_PATH=$(npm root -g) node tests/e2e-audio.js */
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3100";
let fails = 0, passes = 0;
const ok = (n, c, x = "") => { console.log(`${c ? "PASS" : "FAIL"}  ${n} ${c ? "" : x}`); if (c) passes++; else fails++; };
const IDS = ["birthday-wonderland", "little-birthday-surprise", "secret-celebration", "royal-vows", "sacred-beginnings", "under-the-stars", "will-you-be-mine", "sorry-my-favourite-person", "reasons-youre-special", "little-memories", "partners-in-crime", "my-favourite-human"];
const audioReq = (u) => /\.(mp3|wav|ogg|m4a|aac|flac|opus|weba)(\?|$)/i.test(u);
const SPY = () => {
  window.__aud = [];
  for (const k of ["AudioContext", "webkitAudioContext", "OfflineAudioContext"]) { if (window[k]) { const O = window[k]; window[k] = function () { window.__aud.push(k); return new O(...arguments); }; } }
  const A = window.Audio; window.Audio = function () { window.__aud.push("Audio"); return new A(...arguments); };
  const pl = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.__aud.push("play:" + this.tagName + ":" + (this.muted ? "muted" : "UNMUTED")); return pl.apply(this, arguments); };
  if (window.speechSynthesis) { const sp = window.speechSynthesis.speak.bind(window.speechSynthesis); window.speechSynthesis.speak = (u) => { window.__aud.push("speech"); return sp(u); }; }
};
(async () => {
  const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  for (const id of IDS) {
    const c = await b.newContext({ viewport: { width: 1280, height: 800 } }); await c.addInitScript(SPY); const p = await c.newPage(); const errs = [], reqs = [];
    p.on("pageerror", (e) => errs.push(e.message)); p.on("request", (q) => reqs.push(q.url()));
    await p.goto(`${BASE}/preview/${id}`, { waitUntil: "networkidle" }); await p.waitForTimeout(1200);
    ok(`${id}: no sound, mute, volume, speaker or music control`, (await p.getByTestId("bar-sound").count()) === 0 && (await p.getByRole("button", { name: /sound|mute|volume|music|speaker|audio/i }).count()) === 0);
    ok(`${id}: no <audio> element`, (await p.locator("audio").count()) === 0);
    for (let i = 0; i < 4; i++) { await p.evaluate(() => document.querySelector("[data-intro-gate]:not([disabled])")?.click()); await p.waitForTimeout(900); }
    for (const l of [/High five/i, /Share a snack/i, /Blow/i, /Light/i]) await p.getByRole("button", { name: l }).first().click({ timeout: 500 }).catch(() => {});
    await p.waitForTimeout(2500);
    await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(800);
    const aud = await p.evaluate(() => window.__aud.slice());
    ok(`${id}: opening, interacting and scrolling to the end created no audio object or playback`, aud.length === 0, JSON.stringify(aud));
    ok(`${id}: no audio file was requested`, !reqs.some(audioReq), reqs.filter(audioReq).join(","));
    ok(`${id}: no script errors`, errs.length === 0, errs.join("|"));
    await c.close();
  }
  for (const url of ["/", "/templates", "/create/birthday-wonderland", "/pricing"]) {
    const c = await b.newContext({ viewport: { width: 390, height: 800 } }); await c.addInitScript(SPY); const p = await c.newPage(); const reqs = [];
    p.on("request", (q) => reqs.push(q.url()));
    await p.goto(BASE + url, { waitUntil: "networkidle" }); await p.waitForTimeout(1500);
    await p.mouse.click(200, 400).catch(() => {}); await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(800);
    ok(`${url}: no audio object, no audio request, no speaker control`, (await p.evaluate(() => window.__aud.length)) === 0 && !reqs.some(audioReq) && (await p.getByTestId("nav-sound").count()) === 0 && (await p.getByRole("button", { name: /sound|mute|volume|speaker/i }).count()) === 0);
    await c.close();
  }
  await b.close();
  console.log(`\n${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
})();
