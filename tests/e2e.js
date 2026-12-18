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


  // Royal Vows: names are not shown before the opening
  p = await page(b);
  await p.goto(`${BASE}/preview/royal-vows?embed=1`, { waitUntil: "networkidle" });
  ok("royal-vows: couple names hidden before opening", (await opacity(p, "Ira")) < 0.05);
  ok("royal-vows: awaiting copy shown", await visible(p, "An invitation awaits you"));
  // the letter must never hang below the envelope while it is still inside the pocket
  await p.locator('button[aria-label*="wax seal"]').first().click();
  await p.waitForTimeout(300);
  const hang = await p.evaluate(() => {
    const letter = [...document.querySelectorAll("div")].find((d) => d.textContent?.includes("invite you to celebrate") && getComputedStyle(d).backgroundColor === "rgb(255, 250, 242)");
    if (!letter) return -1;
    const clip = letter.parentElement;
    const r = letter.getBoundingClientRect(); const c = clip.getBoundingClientRect();
    const cp = getComputedStyle(clip).clipPath;
    return cp.includes("inset") ? 0 : 1 + (r.bottom > c.bottom ? 1 : 0);
  });
  ok("envelope: letter layer is clipped to the envelope", hang === 0, `(${hang})`);
  await p.waitForTimeout(2600);
  ok("royal-vows: names visible after opening", (await opacity(p, "Ira")) > 0.95);

  // Secret Celebration: details only after the reveal; accessible alternative works
  p = await page(b);
  await p.goto(`${BASE}/preview/secret-celebration?embed=1`, { waitUntil: "networkidle" });
  ok("secret: venue hidden before opening", !(await p.getByText("The secret is out").count()));
  await p.click('button[aria-label^="Break the seal"]'); await p.waitForTimeout(1400);
  await p.click('button:has-text("Reveal without scratching")'); await p.waitForTimeout(1200);
  ok("secret: announcement after reveal", await visible(p, "The secret is out"));
  ok("secret: no console errors", p.errs.length === 0, JSON.stringify(p.errs));

  // Under the Stars: lanterns are sequential and messages persist
  p = await page(b);
  await p.goto(`${BASE}/preview/under-the-stars?embed=1`, { waitUntil: "networkidle" });
  await p.click('button:has-text("Begin")'); await p.waitForTimeout(500);
  ok("stars: lantern 2 locked until lantern 1 released", await p.locator('button[aria-label^="Lantern 2, available after"]').isDisabled());
  await p.locator('button[aria-label="Release lantern 1"]').click({ force: true }); await p.waitForTimeout(2200);
  ok("stars: first message persists", await visible(p, "favourite person"));
  ok("stars: lantern 2 now available", await p.locator('button[aria-label="Release lantern 2"]').isEnabled());
  ok("stars: no console errors", p.errs.length === 0, JSON.stringify(p.errs));

  // Our Little Memories: pages reveal inside the book, controls work
  p = await page(b);
  await p.goto(`${BASE}/preview/little-memories?embed=1`, { waitUntil: "networkidle" });
  await p.click('button[aria-label^="Open the scrapbook"]'); await p.waitForTimeout(1500);
  ok("memories: page 1 of 5", await visible(p, "Page 1 of 5"));
  await p.click('button:has-text("Next")'); await p.waitForTimeout(900);
  ok("memories: next page turns", await visible(p, "Page 2 of 5"));
  ok("memories: no console errors", p.errs.length === 0, JSON.stringify(p.errs));

  // Birthday opening: heading appears after unwrap, only once, rapid taps safe
  p = await page(b);
  await p.goto(`${BASE}/preview/birthday-wonderland?embed=1`, { waitUntil: "networkidle" });
  ok("birthday: heading hidden before opening", (await opacity(p, "Happy")) < 0.05);
  const g = p.locator('button[aria-label^="Tap to open"]');
  await g.click(); await g.click({ force: true, timeout: 300 }).catch(() => {}); await p.waitForTimeout(3400);
  ok("birthday: heading visible after opening", (await opacity(p, "Happy")) > 0.95);

  // Quick Preview: modes, restart, close, focus return
  p = await page(b, { viewport: { width: 1440, height: 900 } });
  await p.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await p.locator("#collection").scrollIntoViewIfNeeded();
  await p.locator('button:has-text("Quick Preview")').first().click(); await p.waitForTimeout(1500);
  ok("quick preview: dialog open", await p.locator("dialog[open]").count() === 1);
  const mobBox = await p.locator("dialog iframe").boundingBox();
  await p.click('button:has-text("Desktop")'); await p.waitForTimeout(900);
  const deskBox = await p.locator("dialog iframe").boundingBox();
  ok("quick preview: desktop mode is wider than mobile", deskBox.width > mobBox.width * 1.8, `(${Math.round(mobBox.width)} -> ${Math.round(deskBox.width)})`);
  ok("quick preview: iframe fits viewport", deskBox.y + deskBox.height <= 900);
  await p.click('button:has-text("Restart")'); await p.waitForTimeout(500);
  await p.click('dialog button:has-text("Close")'); await p.waitForTimeout(500);
  ok("quick preview: closes", await p.locator("dialog[open]").count() === 0);
  ok("quick preview: no console errors", p.errs.length === 0, JSON.stringify(p.errs));

  await b.close();
  console.log(fails ? `\n${fails} FAILED` : "\nall passed");
  process.exit(fails ? 1 : 0);
})();
