/* eslint-disable @typescript-eslint/no-require-imports */
/* Polish-phase tests: accessibility (axe-core + keyboard), cinematic scroll, tap previews, cleanup, touch targets.
 * Usage: BASE=http://localhost:3100 node tests/e2e-polish.js  (production server started with DEMO_FIXTURES=true; global Playwright) */
const { chromium } = require("playwright");
const fs = require("fs");
const BASE = process.env.BASE || "http://localhost:3100";
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
let fails = 0;
const ok = (n, c, x = "") => { console.log(`${c ? "PASS" : "FAIL"}  ${n} ${x}`); if (!c) fails++; };
const SLUGS = ["birthday-wonderland", "royal-vows", "sacred-beginnings", "secret-celebration", "under-the-stars", "little-memories", "will-you-be-mine", "my-favourite-human", "partners-in-crime", "sorry-my-favourite-person", "reasons-youre-special", "little-birthday-surprise"];
const GATE = "skip the envelope|tap to open|tap to enter|tap to break|open the|begin|tap the wax|tap to";
async function page(b, o = {}) { const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, ...o })).newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(e.message)); return p; }
async function axe(p) {
  await p.evaluate(AXE);
  return p.evaluate(() => axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } }).then((r) => r.violations.map((v) => { /* a scroll-linked Unveil word is legitimately part-way through its fade while it crosses the viewport edge */ const n = v.id === "color-contrast" ? v.nodes.filter((nd) => !/unveil-word/.test(nd.html)) : v.nodes; return n.length ? `${v.id}:${n.length}` : null; }).filter(Boolean)));
}

(async () => {
  const b = await chromium.launch();
  let p;

  // ---- axe-core on app screens ----
  for (const r of ["/", "/create/royal-vows", "/gifts", "/account/sign-in", "/account/settings", "/demo/checkout", "/demo/orders", "/demo/share", "/admin/overview", "/privacy", "/contact", "/refunds", "/g/fixtureoff0001", "/create/royal-vows/publish"]) {
    p = await page(b); await p.goto(BASE + r, { waitUntil: "networkidle" }); await p.waitForTimeout(1200);
    const v = await axe(p); ok(`a11y (axe, WCAG 2.2 AA tags): ${r}`, v.length === 0, v.join(","));
  }
  // ---- axe-core on every template in four states ----
  for (const s of SLUGS) {
    p = await page(b); await p.goto(`${BASE}/preview/${s}?embed=1`, { waitUntil: "networkidle" }); await p.waitForTimeout(900);
    const all = [...await axe(p)];
    await p.evaluate((re) => { const r = new RegExp(re, "i"); [...document.querySelectorAll("button")].find((x) => r.test((x.getAttribute("aria-label") || "") + x.textContent))?.click(); }, GATE);
    await p.waitForTimeout(3500); all.push(...await axe(p));
    await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight / 2)); await p.waitForTimeout(1600); all.push(...await axe(p));
    await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(1600); all.push(...await axe(p));
    ok(`a11y (axe) template ${s}: closed/opened/mid/end`, all.length === 0, [...new Set(all)].join(","));
  }

  // ---- Keyboard operation of the interactive objects ----
  p = await page(b, { viewport: { width: 1280, height: 900 } });
  await p.goto(BASE, { waitUntil: "networkidle" }); await p.waitForTimeout(800);
  await p.getByRole("button", { name: "Tap to unwrap the gift" }).focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(2500);
  ok("keyboard: hero gift opens with Enter", await p.getByRole("button", { name: "The gift is open" }).count() === 1);
  ok("keyboard: hero offers Replay", await p.getByRole("button", { name: /Replay/ }).count() >= 1);
  const lantern = p.locator('#romantic button[aria-label^="Lantern 1"]'); await lantern.focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(900);
  ok("keyboard: lantern lights with Enter", /lit/.test(await lantern.getAttribute("aria-label")));
  const balloon = p.locator('#birthday button[aria-label^="Pop balloon"]').first();
  if (await balloon.count()) { await balloon.focus(); await p.keyboard.press("Space"); await p.waitForTimeout(800); ok("keyboard: balloon pops with Space", await p.locator("#birthday").innerText().then((t) => /1 OF 6|1 of 6/i.test(t))); }
  const env = p.locator("#final-surprise button[aria-label]").first(); await env.focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(4500);
  ok("keyboard: final envelope opens and CTA appears", await p.getByRole("link", { name: "Create a Gift" }).first().isVisible());
  ok("a11y: one h1 on the homepage", await p.locator("h1").count() === 1);

  // ---- Dialog focus: the enquiry dialog traps focus and returns it to its opener ----
  p = await page(b, { viewport: { width: 1440, height: 900 } }); await p.goto(BASE + "/packs/wedding-story-pack", { waitUntil: "networkidle" });
  const eq = p.getByRole("button", { name: "Enquire about this pack" }); await eq.focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(500);
  ok("dialog: enquiry dialog opens", await p.locator("dialog[open]").count() === 1);
  await p.keyboard.press("Escape"); await p.waitForTimeout(400);
  ok("dialog: closes with Escape and restores focus", await p.locator("dialog[open]").count() === 0 && /Enquire about this pack/.test(await p.evaluate(() => document.activeElement?.textContent || "")));

  // ---- Touch targets (WCAG 2.2 SC 2.5.8: at least 24x24 CSS px) on primary screens ----
  for (const r of ["/", "/gifts", "/account/sign-in", "/demo/checkout"]) {
    p = await page(b, { hasTouch: true }); await p.goto(BASE + r, { waitUntil: "networkidle" }); await p.waitForTimeout(900);
    const small = await p.evaluate(() => [...document.querySelectorAll("button, a[href], input:not([type=hidden]), select, summary")].filter((e) => { const c = getComputedStyle(e); const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0 && c.visibility !== "hidden" && !e.closest("[aria-hidden=true]") && !e.matches(".sr-only,.sr-only-focusable") && !(e.tagName === "A" && c.display === "inline" && e.closest("p,li")) && (q.width < 24 || q.height < 24); }).map((e) => (e.getAttribute("aria-label") || e.textContent || e.tagName).trim().slice(0, 30)));
    ok(`touch targets >= 24px: ${r}`, small.length === 0, JSON.stringify(small.slice(0, 4)));
  }

  // ---- Cinematic scroll: camera push-in and parallax respond, then clean up ----
  p = await page(b, { viewport: { width: 1280, height: 800 } });
  await p.goto(BASE, { waitUntil: "networkidle" });
  const scale = async () => p.evaluate(() => getComputedStyle(document.querySelector("#romantic .cam-push")).transform);
  await p.evaluate(() => scrollTo({ top: document.querySelector("#romantic").offsetTop - 200, behavior: "instant" })); await p.waitForTimeout(500); const a = await scale();
  await p.evaluate(() => scrollTo({ top: document.querySelector("#romantic").offsetTop + 300, behavior: "instant" })); await p.waitForTimeout(500); const c = await scale();
  ok("scroll: romantic world camera pushes in while scrolling", a !== c && a !== "none", `${a} -> ${c}`);
  ok("wedding: one immersive doorway stage replaces the old scroll card", await p.evaluate(() => document.querySelectorAll("#wedding [data-testid=wedding-stage]").length === 1));
  ok("scroll: page remains natively scrollable (no scroll lock)", await p.evaluate(() => getComputedStyle(document.documentElement).overflow !== "hidden" && getComputedStyle(document.body).overflow !== "hidden"));
  p = await page(b, { reducedMotion: "reduce", viewport: { width: 1280, height: 800 } }); await p.goto(BASE, { waitUntil: "networkidle" });
  ok("scroll: reduced motion disables the camera and depth transforms", await p.evaluate(() => getComputedStyle(document.querySelector("#romantic .cam-push")).transform === "none"));
  // Listener cleanup: navigating away from a template removes its audio and scroll work
  p = await page(b); await p.goto(`${BASE}/preview/birthday-wonderland`, { waitUntil: "networkidle" });
  await p.getByTestId("bar-sound").click(); await p.waitForTimeout(400); await p.getByRole("button", { name: "Music and volume" }).click(); await p.getByTestId("music-toggle").click(); await p.waitForTimeout(400);
  await p.goto(`${BASE}/privacy`, { waitUntil: "networkidle" }); await p.waitForTimeout(600);
  ok("cleanup: no page errors after leaving a template with music playing", p.errs.length === 0, JSON.stringify(p.errs));

  await b.close();
  console.log(fails ? `\n${fails} FAILED` : "\nall passed");
  process.exit(fails ? 1 : 0);
})();
