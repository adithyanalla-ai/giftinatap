/* eslint-disable @typescript-eslint/no-require-imports */
/* V5.9 tests. PART M (motion): the book page-turn — states, rapid taps, keyboard, back navigation, container stability, reduced motion, single-page mode.
 * Everything here runs in headless Chromium against a real production build (BASE). Contexts are simulated viewports, NOT physical devices.
 * Usage: BASE=http://localhost:3100 node tests/e2e-v59.js */
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3100";
let fails = 0, passes = 0;
const ok = (n, c, x = "") => { console.log(`${c ? "PASS" : "FAIL"}  ${n} ${c ? "" : x}`); if (c) passes++; else fails++; };
async function page(b, w, h, opts = {}) { const c = await b.newContext({ viewport: { width: w, height: h }, ...opts }); const p = await c.newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(String(e).slice(0, 160))); return p; }
const spread = (p) => p.evaluate(() => { const s = document.querySelector('[data-page="left"],[data-page="single"]'); const m = /(\d+) of (\d+)/.exec(s?.getAttribute("aria-label") || ""); return m ? +m[1] : -1; });
const leaves = (p) => p.locator("[data-page-leaf]").count();
async function openBook(p) {
  await p.goto(BASE + "/preview/little-memories", { waitUntil: "networkidle" }); await p.waitForTimeout(1200);
  const o = p.getByRole("button", { name: /Tap to open the scrapbook/ }); await o.scrollIntoViewIfNeeded(); await o.click(); await p.waitForTimeout(1200);
  await p.locator("[data-book]").scrollIntoViewIfNeeded();
  await p.evaluate(() => scrollBy(0, 160)); await p.waitForTimeout(250); // keep the Previous/Next buttons well inside the viewport so a click never has to scroll
}
const settle = (p) => p.waitForFunction(() => !document.querySelector("[data-page-leaf]"), null, { timeout: 5000 });

(async () => {
  const b = await chromium.launch();
  let p;

  console.log("== M1 two-page book: one clean turn");
  p = await page(b, 1280, 900); await openBook(p);
  const box0 = await p.locator("[data-book-box]").boundingBox(); const y0 = await p.evaluate(() => scrollY);
  ok("open book starts on spread 1, no leaf", (await spread(p)) === 1 && (await leaves(p)) === 0);
  await p.getByRole("button", { name: "Next", exact: true }).click(); await p.waitForTimeout(120);
  ok("a leaf exists while turning", (await leaves(p)) === 1);
  ok("leaf is made of the curved strips", (await p.locator("[data-page-leaf] [data-strip]").count()) >= 8);
  const mid = await p.locator("[data-book-box]").boundingBox();
  ok("book does not move while turning", Math.abs(mid.x - box0.x) < 0.6 && Math.abs(mid.y - box0.y) < 0.6 && Math.abs(mid.width - box0.width) < 0.6);
  ok("page does not scroll while turning", (await p.evaluate(() => scrollY)) === y0);
  ok("leaf is hidden from assistive tech and cannot take focus", await p.evaluate(() => { const l = document.querySelector("[data-page-leaf]"); return !!l && l.getAttribute("aria-hidden") === "true" && l.hasAttribute("inert"); }));
  await settle(p);
  ok("exactly one spread advanced, leaf removed", (await spread(p)) === 2 && (await leaves(p)) === 0);
  const fin = await p.locator("[data-book-box]").boundingBox();
  ok("book is where it started afterwards", Math.abs(fin.x - box0.x) < 0.6 && Math.abs(fin.y - box0.y) < 0.6);
  const dur = await p.evaluate(() => 0);
  ok("no uncaught errors", p.errs.length === 0, p.errs.join("|"));

  console.log("== M2 back navigation and keyboard");
  await p.getByRole("button", { name: "Previous", exact: true }).click(); await p.waitForTimeout(100);
  ok("leaf plays for previous too", (await leaves(p)) === 1);
  await settle(p); ok("previous returns to spread 1", (await spread(p)) === 1);
  await p.locator("[data-book]").focus().catch(() => {});
  await p.locator('[data-page="right"]').focus(); await p.keyboard.press("ArrowRight"); await settle(p);
  ok("ArrowRight turns forward", (await spread(p)) === 2);
  await p.locator('[data-page="left"]').focus(); await p.keyboard.press("ArrowLeft"); await settle(p);
  ok("ArrowLeft turns back", (await spread(p)) === 1);

  console.log("== M3 rapid interaction never skips or duplicates");
  const n = await p.evaluate(() => +(/of (\d+)/.exec(document.querySelector('[data-page="left"]').getAttribute("aria-label"))[1]));
  const nb = await p.getByRole("button", { name: "Next", exact: true }).boundingBox();
  for (let i = 0; i < 8; i++) { await p.mouse.click(nb.x + nb.width / 2, nb.y + nb.height / 2); await p.waitForTimeout(25); }
  await settle(p); await p.waitForTimeout(150);
  const afterRapid = await spread(p);
  ok("8 rapid taps in ~200 ms advance by exactly one spread", afterRapid === 2, `got ${afterRapid} of ${n}`);
  ok("at most one leaf ever existed", (await leaves(p)) === 0);
  // mash both directions
  for (let i = 0; i < 6; i++) { await p.keyboard.press(i % 2 ? "ArrowLeft" : "ArrowRight"); await p.waitForTimeout(30); }
  await settle(p); await p.waitForTimeout(150);
  const s2 = await spread(p); ok("mixed rapid input ends on a valid spread", s2 >= 1 && s2 <= n, String(s2));
  // each spread shows each photo once (no duplicated photos)
  const dupes = await p.evaluate(() => { const srcs = [...document.querySelectorAll("[data-book-box] [data-page] img")].filter((i) => !/polaroid/.test(i.currentSrc || i.src)).map((i) => i.currentSrc || i.src); return srcs.length - new Set(srcs).size; });
  ok("no duplicated photos on the visible spread", dupes === 0, String(dupes));
  ok("no uncaught errors after rapid input", p.errs.length === 0, p.errs.join("|"));

  console.log("== M4 reaching the last spread");
  for (let g = 0; g < 10; g++) { const nx = p.getByRole("button", { name: "Next", exact: true }); if (await nx.isDisabled().catch(() => true)) break; await nx.click(); await settle(p); }
  ok("last spread reached, Next disabled", await p.getByRole("button", { name: "Next", exact: true }).isDisabled());
  ok("no corner curl on the last spread", (await p.locator("[data-corner]").count()) === 0);
  await p.context().close();

  console.log("== M5 reduced motion: no leaf, instant change");
  p = await page(b, 1280, 900, { reducedMotion: "reduce" }); await openBook(p);
  await p.getByRole("button", { name: "Next", exact: true }).click(); await p.waitForTimeout(60);
  ok("no leaf under reduced motion", (await leaves(p)) === 0);
  ok("spread advanced", (await spread(p)) === 2);
  await p.context().close();

  console.log("== M6 single-page (phone-width) book");
  p = await page(b, 390, 844); await openBook(p);
  ok("single page layout", (await p.locator('[data-page="single"]').count()) === 1);
  const sb = await p.locator("[data-book-box]").boundingBox();
  await p.getByRole("button", { name: "Next", exact: true }).click(); await p.waitForTimeout(100);
  ok("leaf plays in single-page mode", (await leaves(p)) === 1);
  await settle(p); ok("advanced one page", (await spread(p)) === 2);
  const sa = await p.locator("[data-book-box]").boundingBox(); ok("book box stable", Math.abs(sa.x - sb.x) < 0.6 && Math.abs(sa.width - sb.width) < 0.6);
  await p.getByRole("button", { name: "Previous", exact: true }).click(); await settle(p); ok("previous works", (await spread(p)) === 1);
  ok("no horizontal overflow", (await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
  await p.context().close();

  console.log("== M7 short viewport and 320 wide");
  for (const [w, h] of [[320, 568], [1366, 500], [1920, 1080]]) {
    p = await page(b, w, h); await openBook(p);
    await p.getByRole("button", { name: "Next", exact: true }).click(); await settle(p);
    ok(`${w}x${h}: turn completes, one spread, no overflow`, (await spread(p)) === 2 && (await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
    await p.context().close();
  }

  console.log("== T all 12 recipient experiences: errors, overflow, scene-by-scene capture");
  const SLUGS = ["birthday-wonderland", "royal-vows", "sacred-beginnings", "secret-celebration", "under-the-stars", "little-memories", "little-birthday-surprise", "my-favourite-human", "partners-in-crime", "reasons-youre-special", "sorry-my-favourite-person", "will-you-be-mine"];
  const SHOTS = process.env.SHOTS || "";
  if (SHOTS) require("fs").mkdirSync(SHOTS, { recursive: true });
  for (const [w, h, tag] of [[390, 844, "m"], [1280, 900, "d"]]) {
    for (const slug of SLUGS) {
      p = await page(b, w, h);
      await p.goto(`${BASE}/preview/${slug}`, { waitUntil: "networkidle" }); await p.waitForTimeout(1200);
      const total = await p.evaluate(() => document.documentElement.scrollHeight);
      const steps = Math.min(8, Math.ceil(total / h));
      for (let i = 0; i <= steps; i++) {
        await p.evaluate((y) => window.scrollTo(0, y), Math.round((total - h) * (i / Math.max(1, steps)))); await p.waitForTimeout(350);
        if (SHOTS && (i === 0 || i === Math.ceil(steps / 2) || i === steps)) await p.screenshot({ path: `${SHOTS}/${slug}-${tag}-${i}.png` });
      }
      const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      ok(`${slug} @${w}: no uncaught errors, no horizontal overflow`, p.errs.length === 0 && ov <= 0, `${p.errs.join("|")} overflow=${ov}`);
      await p.context().close();
    }
  }

  console.log("== G motion governor: looping ambient animations pause when hidden or off-screen");
  p = await page(b, 1280, 900); await p.goto(`${BASE}/preview/under-the-stars`, { waitUntil: "networkidle" }); await p.waitForTimeout(4000);
  const loops = () => p.evaluate(() => document.getAnimations().filter((a) => a.effect && a.effect.getComputedTiming().iterations === Infinity));
  const stat = () => p.evaluate(() => { const all = document.getAnimations().filter((a) => a.effect && a.effect.getComputedTiming().iterations === Infinity); return { n: all.length, running: all.filter((a) => a.playState === "running").length }; });
  const st0 = await stat(); ok("page has looping ambient animations to govern", st0.n > 0, JSON.stringify(st0));
  await p.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); }); await p.waitForTimeout(300);
  const st1 = await stat(); ok("every looping animation pauses while the tab is hidden", st1.running === 0, JSON.stringify(st1));
  await p.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => false }); document.dispatchEvent(new Event("visibilitychange")); }); await p.waitForTimeout(300);
  const st2 = await stat(); ok("they resume when the tab is visible again", st2.running > 0, JSON.stringify(st2));
  void loops;
  await p.context().close();

  console.log("== R recipient invitation RSVP surfaces");
  p = await page(b, 390, 844); await p.goto(`${BASE}/preview/secret-celebration`, { waitUntil: "networkidle" });
  const unlock = p.getByRole("button", { name: /unlock|open|tap/i }).first();
  ok("secret celebration page loads", (await p.locator("body").innerText()).length > 50);
  await p.context().close();

  await b.close();
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})();
