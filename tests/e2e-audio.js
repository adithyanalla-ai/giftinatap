/* eslint-disable @typescript-eslint/no-require-imports, @typescript-eslint/no-unused-expressions */
/** V6.0.1 sound sweep across all 12 templates (headless Chrome, real Web Audio graph).
 *  Music was removed: this suite asserts that NO music is ever started, no audio file or <audio> element exists, the music/volume
 *  controls are absent, and the short synthesised sound effects (optional, off until the visitor asks) still behave.
 *  It does NOT prove a loudspeaker produced sound; that needs a human listening on a device.
 *  Usage: BASE=http://localhost:3100 NODE_PATH=$(npm root -g) node tests/e2e-audio.js */
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3100";
let fails = 0, passes = 0;
const ok = (n, c, x = "") => { console.log(`${c ? "PASS" : "FAIL"}  ${n} ${c ? "" : x}`); if (c) passes++; else fails++; };
const IDS = ["birthday-wonderland", "little-birthday-surprise", "secret-celebration", "royal-vows", "sacred-beginnings", "under-the-stars", "will-you-be-mine", "sorry-my-favourite-person", "reasons-youre-special", "little-memories", "partners-in-crime", "my-favourite-human"];
const diag = (p) => p.evaluate(() => ({ ev: window.__giatAudio?.events.slice() ?? [], state: window.__giatAudio?.state() ?? "none" }));
const audioReq = (u) => /\.(mp3|wav|ogg|m4a|aac|flac|opus|weba)(\?|$)/i.test(u);

(async () => {
  const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  for (const id of IDS) {
    const c = await b.newContext({ viewport: { width: 1280, height: 800 } }); const p = await c.newPage(); const errs = [], reqs = [];
    p.on("pageerror", (e) => errs.push(e.message)); p.on("request", (q) => reqs.push(q.url()));
    await p.goto(`${BASE}/preview/${id}`, { waitUntil: "networkidle" });
    let d = await diag(p);
    ok(`${id}: nothing plays or unlocks before the visitor asks`, d.state !== "running" && d.ev.length === 0, JSON.stringify(d));
    ok(`${id}: no music, volume or soundtrack control is offered`, (await p.getByTestId("music-toggle").count()) === 0 && (await p.getByTestId("volume").count()) === 0 && (await p.getByRole("button", { name: /music|volume|soundtrack/i }).count()) === 0);
    ok(`${id}: no <audio> element on the page`, (await p.locator("audio").count()) === 0);
    const bar = p.getByTestId("bar-sound");
    await bar.click(); await p.waitForTimeout(900);
    d = await diag(p);
    ok(`${id}: sound effects can be enabled (running context)`, d.state === "running" && d.ev.includes("enabled"), JSON.stringify(d));
    await p.evaluate(() => document.querySelector("[data-intro-gate]")?.click()); await p.waitForTimeout(3500);
    d = await diag(p);
    ok(`${id}: no music scene started, even after opening and sound on`, !d.ev.some((e) => /^music:/.test(e)), JSON.stringify(d.ev));
    await bar.click(); await p.waitForTimeout(500);
    ok(`${id}: effects can be turned off again`, (await bar.getAttribute("aria-pressed")) === "false");
    ok(`${id}: no audio file was requested`, !reqs.some(audioReq), reqs.filter(audioReq).join(","));
    ok(`${id}: no script errors`, errs.length === 0, errs.join("|"));
    await c.close();
  }
  const c = await b.newContext({ viewport: { width: 1280, height: 800 } }); const p = await c.newPage();
  await p.goto(`${BASE}/preview/under-the-stars`, { waitUntil: "networkidle" });
  await p.getByTestId("bar-sound").click(); await p.waitForTimeout(800);
  await p.evaluate(() => window.next.router.push("/")); await p.waitForTimeout(3000);
  const d = await diag(p);
  ok("leaving a preview releases the audio context", d.ev.includes("dispose") && d.state !== "running", JSON.stringify(d));
  await c.close(); await b.close();
  console.log(`\n${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
})();
