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

async function studioPart(w, h) {
  const p = await page(global.B, w, h);
  await p.goto(BASE + "/create/royal-vows", { waitUntil: "networkidle" }); await p.waitForTimeout(1000);
  const png = async (c) => Buffer.from((await p.evaluate((col) => { const k = document.createElement("canvas"); k.width = k.height = 64; const g = k.getContext("2d"); g.fillStyle = col; g.fillRect(0, 0, 64, 64); return k.toDataURL("image/png"); }, c)).split(",")[1], "base64");
  await p.getByRole("button", { name: /Photographs/ }).first().click();
  const fi = p.locator('input[type=file][aria-label="Add photos"]');
  await fi.setInputFiles([{ name: "red.png", mimeType: "image/png", buffer: await png("#d00") }, { name: "blue.png", mimeType: "image/png", buffer: await png("#00d") }]); await p.waitForTimeout(1500);
  const items = () => p.locator("[data-photo-item]");
  const colours = () => p.evaluate(async () => { const out = []; for (const li of document.querySelectorAll("[data-photo-item]")) { const im = li.querySelector("img"); if (!im || !im.complete) { out.push("none"); continue; } const c = document.createElement("canvas"); c.width = c.height = 4; const g = c.getContext("2d"); g.drawImage(im, 0, 0, 4, 4); const d = g.getImageData(1, 1, 1, 1).data; out.push(d[0] > d[2] ? "red" : d[2] > d[0] ? "blue" : "other"); } return out; });
  let c0 = (await colours()).filter((x) => x !== "none");
  ok(`studio@${w}: two photos added (red, blue) and shown`, c0.slice(0, 2).join() === "red,blue", c0.join());
  await p.getByRole("button", { name: "Move photo 1 later" }).click(); await p.waitForTimeout(300);
  ok(`studio@${w}: the "move later" button reorders the photographs`, (await colours()).slice(0, 2).join() === "blue,red", (await colours()).join());
  await p.getByRole("button", { name: "Move photo 2 earlier" }).focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(300);
  ok(`studio@${w}: keyboard-only reorder works (focus + Enter)`, (await colours()).slice(0, 2).join() === "red,blue", (await colours()).join());
  const handle = p.locator('[data-drag-handle="0"]'); await handle.scrollIntoViewIfNeeded();
  // HTML5 drag-and-drop driven with real DragEvents (a pointer drag is unreliable under the sticky header at phone width; touch screens use the move buttons)
  const fire = (sel, type) => p.evaluate(([q, t]) => { const el = document.querySelector(q); window.__dt = window.__dt || new DataTransfer(); el.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: window.__dt })); }, [sel, type]);
  await fire('[data-drag-handle="0"]', "dragstart"); await p.waitForTimeout(150); await fire('[data-photo-item="1"]', "dragover"); await p.waitForTimeout(150); await fire('[data-photo-item="1"]', "drop"); await fire('[data-drag-handle="0"]', "dragend");
  await p.waitForTimeout(400);
  ok(`studio@${w}: drag-and-drop reorders the photographs`, (await colours()).slice(0, 2).join() === "blue,red", (await colours()).join());
  const z = p.getByRole("slider", { name: "Zoom for photo 1" }); await z.fill("200"); await p.waitForTimeout(200);
  ok(`studio@${w}: the zoom slider crops non-destructively (CSS scale, original untouched)`, /scale\(2\)/.test((await items().nth(0).locator("img").getAttribute("style")) || ""), String(await items().nth(0).locator("img").getAttribute("style")));
  const before = await items().count();
  const rm = items().nth(0).getByRole("button", { name: "Remove" }); await rm.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" })); await rm.click(); await p.waitForTimeout(300);
  ok(`studio@${w}: removing a photo shows an undo notice, announced politely`, await p.getByTestId("photo-undo").isVisible());
  const rs = p.getByRole("button", { name: "Restore photo" }); await rs.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" })); await rs.click(); await p.waitForTimeout(400);
  const c1 = await colours();
  ok(`studio@${w}: Restore brings the photo back in the same position with its zoom`, c1.slice(0, 2).join() === "blue,red" && /scale\(2\)/.test((await items().nth(0).locator("img").getAttribute("style")) || ""), c1.join());
  ok(`studio@${w}: photo count unchanged after remove + restore`, (await items().count()) === before);
  ok(`studio@${w}: no overflow, no errors`, (await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0 && p.errs.length === 0, p.errs.join("|"));
  await p.screenshot({ path: `${SHOTS}/studio-media-${w}.png` });
  await p.context().close();
}

async function contrastPart() {
  const AXE = require("fs").readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
  for (const [nm, fn] of [["home scrapbook", openHome], ["my-favourite-human gallery", openMfh]]) {
    const p = await page(global.B, 390, 844); await fn(p); await p.evaluate(AXE);
    const bad = await p.evaluate(() => axe.run(document.querySelector("[data-book]").parentElement, { runOnly: ["color-contrast"] }).then((r) => r.violations.flatMap((v) => v.nodes.map((n) => n.html.slice(0, 80)))));
    ok(`${nm}: page controls meet text contrast on their background`, bad.length === 0, bad.join(" | "));
    await p.context().close();
  }
}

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
  console.log("== A2. contrast"); await contrastPart();
  console.log("== B. studio media management");
  for (const [w, h] of [[390, 844], [1280, 900]]) await studioPart(w, h);
  await global.B.close();
  console.log(`\nV5.9.1 browser tests: ${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})();
