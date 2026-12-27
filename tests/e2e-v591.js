/* eslint-disable @typescript-eslint/no-require-imports */
/* V5.9.1 browser tests (headless Chromium against a production build; simulated viewports, NOT physical devices; any backend is a LOCAL MOCK unless stated).
 * Part A: the universal page-turn engine on the homepage scrapbook and My Favourite Human.
 * Usage: BASE=http://localhost:3100 node tests/e2e-v591.js */
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3100";
let fails = 0, passes = 0;
const ok = (n, c, x = "") => { console.log(`${c ? "PASS" : "FAIL"}  ${n} ${c ? "" : x}`); if (c) passes++; else fails++; };
async function page(b, w, h, opts = {}) { const c = await b.newContext({ viewport: { width: w, height: h }, ...opts }); const p = await c.newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(String(e).slice(0, 160))); return p; }
const label = (p) => p.evaluate(() => { const s = document.querySelector("[data-book] section[aria-label^='Page ']"); const m = /Page (\d+) of (\d+)/.exec(s?.getAttribute("aria-label") || ""); return m ? [+m[1], +m[2]] : [-1, -1]; });
const leaves = (p) => p.locator("[data-page-leaf]").count();
const settle = (p) => p.waitForFunction(() => !document.querySelector("[data-page-leaf]"), null, { timeout: 5000 });
const SHOTS = process.env.SHOTS || "/tmp/shots591"; require("fs").mkdirSync(SHOTS, { recursive: true });

async function scrapbookSuite(name, openFn, w, h, opts = {}) {
  const b = global.B; const p = await page(b, w, h, opts); await openFn(p);
  const nextBtn = () => p.getByRole("button", { name: "Next", exact: true }); const prevBtn = () => p.getByRole("button", { name: "Previous", exact: true });
  const [, n] = await label(p);
  ok(`${name}@${w}: book starts on page 1 of ${n}, no leaf`, (await label(p))[0] === 1 && n >= 2 && (await leaves(p)) === 0);
  await nextBtn().scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
  const doc = async () => p.evaluate(() => { const r = document.querySelector("[data-book-box]").getBoundingClientRect(); return [r.x, r.y + scrollY, r.width, scrollY]; });
  const d0 = await doc();
  await nextBtn().click(); await p.waitForTimeout(150);
  ok(`${name}@${w}: a curved leaf plays`, (await leaves(p)) === 1 && (await p.locator("[data-page-leaf] [data-strip]").count()) >= 8);
  await p.locator("[data-book-box]").screenshot({ path: `${SHOTS}/${name}-${w}-mid.png` });
  const d1 = await doc(); await p.waitForTimeout(250); const d2 = await doc();
  ok(`${name}@${w}: book does not move on the page and the page does not scroll during the turn`, Math.abs(d1[0] - d0[0]) < 0.6 && Math.abs(d1[1] - d0[1]) < 0.6 && Math.abs(d1[2] - d0[2]) < 0.6 && d1[3] === d2[3], JSON.stringify({ d0, d1, d2 }));
  await settle(p); ok(`${name}@${w}: exactly one page advanced`, (await label(p))[0] === 2);
  await prevBtn().click(); await settle(p); ok(`${name}@${w}: previous returns`, (await label(p))[0] === 1);
  const nb = await nextBtn().boundingBox();
  for (let i = 0; i < 8; i++) { await p.mouse.click(nb.x + nb.width / 2, nb.y + nb.height / 2); await p.waitForTimeout(25); }
  await settle(p); await p.waitForTimeout(100);
  ok(`${name}@${w}: 8 rapid taps advance exactly one page`, (await label(p))[0] === 2, String(await label(p)));
  await p.locator("[data-book]").focus().catch(() => {});
  await p.locator("[data-book] [tabindex='0']").first().focus(); await p.keyboard.press("ArrowLeft"); await settle(p);
  ok(`${name}@${w}: ArrowLeft turns back`, (await label(p))[0] === 1);
  await p.keyboard.press("ArrowRight"); await settle(p); ok(`${name}@${w}: ArrowRight turns forward`, (await label(p))[0] === 2);
  // first page: Previous disabled; last page: Next disabled
  await p.keyboard.press("ArrowLeft"); await settle(p);
  ok(`${name}@${w}: Previous disabled on first page`, await prevBtn().isDisabled());
  for (let g = 0; g < 12; g++) { if (await nextBtn().isDisabled()) break; await nextBtn().click(); await settle(p); }
  ok(`${name}@${w}: Next disabled on last page`, await nextBtn().isDisabled() && (await label(p))[0] === n);
  const dupes = await p.evaluate(() => { const s = [...document.querySelectorAll("[data-book-box] section img")].map((i) => i.currentSrc || i.src); return s.length - new Set(s).size; });
  ok(`${name}@${w}: no duplicated photographs on screen`, dupes === 0, String(dupes));
  ok(`${name}@${w}: no horizontal overflow, no errors`, (await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0 && p.errs.length === 0, p.errs.join("|"));
  await p.context().close();
}
const openHome = async (p) => { await p.goto(BASE + "/", { waitUntil: "networkidle" }); await p.waitForTimeout(800); const o = p.getByRole("button", { name: /Tap to open the scrapbook/ }).first(); await o.scrollIntoViewIfNeeded(); await o.click(); await p.waitForTimeout(1300); await p.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; document.querySelector("[data-book]").scrollIntoView({ block: "center" }); }); await p.waitForTimeout(1200); };
const openMfh = async (p) => { await p.goto(BASE + "/preview/my-favourite-human", { waitUntil: "networkidle" }); await p.waitForTimeout(1000); await p.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; document.querySelector("[data-book]").scrollIntoView({ block: "center" }); }); await p.waitForTimeout(1200); };

(async () => {
  global.B = await chromium.launch();
  console.log("== A. universal page-turn engine");
  for (const w of [390, 1280]) { await scrapbookSuite("home-scrapbook", openHome, w, w < 500 ? 844 : 900); await scrapbookSuite("my-favourite-human", openMfh, w, w < 500 ? 844 : 900); }
  // reduced motion: no leaf
  for (const [nm, fn] of [["home", openHome], ["mfh", openMfh]]) {
    const p = await page(global.B, 390, 844, { reducedMotion: "reduce" }); await fn(p);
    await p.getByRole("button", { name: "Next", exact: true }).click(); await p.waitForTimeout(80);
    ok(`${nm}: reduced motion changes page without a leaf`, (await leaves(p)) === 0 && (await label(p))[0] === 2); await p.context().close();
  }
  await global.B.close();
  console.log(`\nV5.9.1 browser tests: ${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})();
