/* eslint-disable @typescript-eslint/no-require-imports */
/* Interaction regression tests (Playwright). Usage:
 *   npm run build && npx next start -p 3100 &   then   BASE=http://localhost:3100 npm run test:e2e
 * Requires `playwright` resolvable (global install: NODE_PATH=$(npm root -g)). */
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3100";
let fails = 0;
const ok = (name, cond, extra = "") => { console.log(`${cond ? "PASS" : "FAIL"}  ${name} ${extra}`); if (!cond) fails++; };

async function page(b, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, ...opts });
  const p = await ctx.newPage();
  p.errs = [];
  p.on("pageerror", (e) => p.errs.push(e.message));
  p.on("console", (m) => m.type() === "error" && p.errs.push(m.text().slice(0, 120)));
  return p;
}
const visible = (p, text) => p.getByText(text, { exact: false }).first().isVisible();
const opacity = (p, text) => p.getByText(text, { exact: false }).first().evaluate((el) => { let o = 1; for (let n = el; n; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity); return o; });

(async () => {
  const b = await chromium.launch();

  // Wedding entrance: nothing personal before opening, content after, rapid taps safe.
  let p = await page(b);
  await p.goto(`${BASE}/preview/sacred-beginnings?embed=1`, { waitUntil: "networkidle" });
  ok("wedding: entrance copy shown", await visible(p, "You are warmly invited"));
  ok("wedding: couple names hidden before opening", (await opacity(p, "Ananya")) < 0.05);
  const tap = p.locator('button[aria-label^="Tap to enter"]');
  await tap.click(); await tap.click({ force: true, timeout: 500 }).catch(() => {});
  await p.waitForTimeout(3600);
  ok("wedding: phase revealed after open", (await p.locator("section[data-phase]").getAttribute("data-phase")) === "revealed");
  ok("wedding: couple names visible", (await opacity(p, "Ananya")) > 0.95);
  ok("wedding: message visible", (await opacity(p, "With the blessings")) > 0.95);
  ok("wedding: page scrolls to ceremonies", await p.getByText("Ceremonies").first().count() > 0);
  await p.click('button:has-text("Replay entrance")');
  ok("wedding: replay returns to closed", (await p.locator("section[data-phase]").getAttribute("data-phase")) === "closed");
  ok("wedding: no console errors", p.errs.length === 0, JSON.stringify(p.errs));

  // Skip path
  p = await page(b);
  await p.goto(`${BASE}/preview/sacred-beginnings?embed=1`, { waitUntil: "networkidle" });
  await p.click('button:has-text("View invitation")'); await p.waitForTimeout(3200);
  ok("wedding: skip reveals invitation", (await opacity(p, "Ananya")) > 0.95);

  // Reduced motion: immediate reveal
  p = await page(b, { reducedMotion: "reduce" });
  await p.goto(`${BASE}/preview/sacred-beginnings?embed=1`, { waitUntil: "networkidle" });
  await p.click('button[aria-label^="Tap to enter"]'); await p.waitForTimeout(500);
  ok("wedding: reduced motion reveals quickly", (await opacity(p, "Ananya")) > 0.95);

  // Envelope (Royal Vows): letter emerges, details appear only after opening
  p = await page(b);
  await p.goto(`${BASE}/preview/royal-vows?embed=1`, { waitUntil: "networkidle" });
  const seal = p.locator('button[aria-label*="wax seal"]').first();
  ok("envelope: seal present", await seal.count() > 0);
  await seal.click(); await p.waitForTimeout(2600);
  ok("envelope: letter readable after opening", await visible(p, "invite you to celebrate"));
  ok("envelope: no console errors", p.errs.length === 0, JSON.stringify(p.errs));

  // Birthday: wish extinguishes candles
  p = await page(b);
  await p.goto(`${BASE}/preview/birthday-wonderland?embed=1`, { waitUntil: "networkidle" });
  await p.click('button:has-text("Skip the unwrapping")').catch(() => {});
  await p.getByRole("button", { name: "Make a Wish" }).scrollIntoViewIfNeeded();
  await p.getByRole("button", { name: "Make a Wish" }).click(); await p.waitForTimeout(800);
  ok("birthday: wish message appears", await visible(p, "Wish made"));

  await b.close();
  console.log(fails ? `\n${fails} FAILED` : "\nall passed");
  process.exit(fails ? 1 : 0);
})();
