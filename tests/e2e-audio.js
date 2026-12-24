/* eslint-disable @typescript-eslint/no-require-imports, @typescript-eslint/no-unused-expressions */
/** Audio sweep across all 12 templates on a real Web Audio graph (headless Chrome). Reads the AudioContext state, the master
 *  analyser level and the event log. It does NOT prove a loudspeaker produced sound; that needs a human listening on a device.
 *  Usage: BASE=http://localhost:3100 NODE_PATH=$(npm root -g) node tests/e2e-audio.js */
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3100";
let fails = 0, passes = 0;
const ok = (n, c, x = "") => { console.log(`${c ? "PASS" : "FAIL"}  ${n} ${c ? "" : x}`); c ? passes++ : fails++; };
const SCENES = { "birthday-wonderland": "birthday", "little-birthday-surprise": "birthday", "secret-celebration": "bright", "royal-vows": "wedding", "sacred-beginnings": "wedding", "under-the-stars": "romantic", "will-you-be-mine": "romantic", "my-favourite-human": "romantic", "partners-in-crime": "friendship", "little-memories": "memory", "sorry-my-favourite-person": "tender", "reasons-youre-special": "tender" };
const diag = (p) => p.evaluate(() => ({ ev: window.__giatAudio?.events.slice() ?? [], state: window.__giatAudio?.state() ?? "none", ctxs: window.__giatAudio?.contexts ?? 0 }));
const level = (p, ms = 1500) => p.evaluate(async (ms) => { let m = 0; const t = performance.now(); while (performance.now() - t < ms) { m = Math.max(m, window.__giatAudio.level()); await new Promise((r) => setTimeout(r, 40)); } return m; }, ms);
const musicStarts = (ev) => ev.filter((e) => /^music:(?!stop)/.test(e)).length - ev.filter((e) => e === "music:stop").length;

(async () => {
  const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  for (const [id, scene] of Object.entries(SCENES)) {
    const c = await b.newContext({ viewport: { width: 1280, height: 800 } }); const p = await c.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(`${BASE}/preview/${id}`, { waitUntil: "networkidle" });
    let d = await diag(p);
    ok(`${id}: nothing plays or unlocks before the visitor asks`, d.state !== "running" && musicStarts(d.ev) === 0, JSON.stringify(d));
    const bar = p.getByTestId("bar-sound"); await bar.click(); await p.waitForTimeout(900);
    d = await diag(p);
    ok(`${id}: Enable sound unlocks a running AudioContext`, d.state === "running" && d.ev.includes("enabled"), JSON.stringify(d));
    await p.evaluate(() => document.querySelector("[data-intro-gate]")?.click()); await p.waitForTimeout(1200);
    d = await diag(p);
    await p.getByRole("button", { name: "Music and volume" }).click();
    const tgl = p.getByTestId("music-toggle");
    if (await tgl.count()) {
      if (musicStarts(d.ev) === 0) { await tgl.first().click(); await p.waitForTimeout(3200); d = await diag(p); }
      ok(`${id}: ambience starts with the right scene (${scene}) and exactly one soundtrack runs`, d.ev.includes("music:" + scene) && musicStarts(d.ev) === 1, JSON.stringify(d.ev));
      ok(`${id}: the master output carries a signal while the ambience plays`, (await level(p, 2200)) > 0.002);
      await p.getByTestId("volume").fill("0"); await p.waitForTimeout(1500);
      ok(`${id}: volume 0 silences the output`, (await level(p, 800)) < 0.002);
      await p.getByTestId("volume").fill("0.6"); await p.waitForTimeout(1200);
      ok(`${id}: raising the volume restores the signal`, (await level(p, 1500)) > 0.002);
    } else ok(`${id}: ambience control reachable`, false, "no music-toggle in the music panel");
    // mute stops the signal
    await bar.click(); await p.waitForTimeout(1800);
    ok(`${id}: Mute silences the output`, (await level(p, 800)) < 0.002, `level after mute`);
    await bar.click(); await p.waitForTimeout(900);
    ok(`${id}: Sound can be turned back on`, (await diag(p)).state === "running");
    ok(`${id}: no script errors`, errs.length === 0, errs.join("|"));
    await c.close();
  }

  // navigation cleanup + preview switching: one soundtrack at a time, nothing lingers after leaving
  const c = await b.newContext({ viewport: { width: 1280, height: 800 } }); const p = await c.newPage();
  await p.goto(`${BASE}/preview/under-the-stars`, { waitUntil: "networkidle" });
  await p.getByTestId("bar-sound").click(); await p.waitForTimeout(800);
  await p.evaluate(() => document.querySelector("[data-intro-gate]")?.click()); await p.waitForTimeout(1200);
  if ((await diag(p)).ev.filter((e) => e.startsWith("music:") && e !== "music:stop").length === 0) { await p.getByRole("button", { name: "Music and volume" }).click(); await p.getByTestId("music-toggle").first().click(); await p.waitForTimeout(1500); }
  await p.evaluate(() => window.next.router.push("/preview/little-memories")); await p.waitForTimeout(2500);
  let d = await diag(p);
  ok("switching preview via client navigation never leaves two soundtracks running", musicStarts(d.ev) <= 1, JSON.stringify(d.ev));
  await p.evaluate(() => window.next.router.push("/")); await p.waitForTimeout(3000);
  d = await diag(p);
  ok("leaving a preview stops its music and releases the audio context", musicStarts(d.ev) === 0 && d.ev.includes("dispose") && d.state !== "running", JSON.stringify(d));
  ok("sound control on the homepage does not claim sound is playing", (await level(p, 600)) < 0.002);
  await c.close(); await b.close();
  console.log(`\n${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
})();
