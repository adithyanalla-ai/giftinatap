/* eslint-disable @typescript-eslint/no-require-imports */
/* Records the REAL sample experiences for the animated homepage cards.
 * For each template it opens the experience in a phone-sized viewport, then captures one screenshot per
 * screen while scrolling (or turning the book), and writes the raw tiles to .films/<slug>-<n>.png.
 * scripts/convert-films.py stitches them into public/previews/<slug>-film.webp.
 * Usage: node scripts/capture-films.js [baseUrl]   (needs a running production server) */
const { chromium } = require("playwright");
const fs = require("fs");
const BASE = process.argv[2] || "http://localhost:3100";
const OUT = ".films";
const ONLY = (process.env.ONLY || "").split(",").filter(Boolean); // ONLY=slug1,slug2 limits the run
if (!ONLY.length) fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const H = 844;
const PLAN = {
  "birthday-wonderland": { open: 'button[aria-label^="Tap to open"]', wait: 3500 },
  "royal-vows": { js: "skip the envelope", wait: 1500 },
  "sacred-beginnings": { open: 'button[aria-label^="Tap to enter"]', wait: 4200 },
  "secret-celebration": { open: 'button[aria-label^="Break the seal"]', then: 'button:has-text("Reveal without scratching")', wait: 3000 },
  "under-the-stars": { open: 'button:has-text("Begin")', wait: 2500 },
  "little-memories": { open: 'button[aria-label^="Open the scrapbook"]', book: 3, wait: 1800 },
  "will-you-be-mine": { open: 'button[aria-label^="Tap to open the letter"]', wait: 1200 },
  "my-favourite-human": { wait: 800 },
  "partners-in-crime": { wait: 800 },
  "sorry-my-favourite-person": { wait: 800 },
  "reasons-youre-special": { open: 'button[aria-label="Tap to open the gift"]', wait: 1200 },
  "little-birthday-surprise": { wait: 800 },
};
(async () => {
  const b = await chromium.launch();
  for (const [slug, plan] of Object.entries(PLAN)) {
    if (ONLY.length && !ONLY.includes(slug)) continue;
    const ctx = await b.newContext({ viewport: { width: 390, height: H }, deviceScaleFactor: 1.25, isMobile: true, hasTouch: true });
    const p = await ctx.newPage();
    await p.goto(`${BASE}/preview/${slug}?embed=1`, { waitUntil: "networkidle" });
    await p.addStyleTag({ content: "[data-ribbon]{display:none!important}" });
    await p.waitForTimeout(1200);
    if (plan.js) await p.evaluate((re) => { const r = new RegExp(re, "i"); [...document.querySelectorAll("button")].find((x) => r.test(x.textContent || ""))?.click(); }, plan.js);
    else if (plan.open) await p.click(plan.open, { force: true, timeout: 4000 }).catch(() => console.log("no open", slug));
    if (plan.then) { await p.waitForTimeout(1500); await p.click(plan.then, { force: true, timeout: 4000 }).catch(() => console.log("no then", slug)); }
    await p.waitForTimeout(plan.wait);
    const tiles = [];
    const snap = async () => { const f = `${OUT}/${slug}-${tiles.length}.png`; await p.screenshot({ path: f }); tiles.push(f); };
    if (plan.book) {
      await snap();
      for (let i = 0; i < plan.book; i++) { await p.click('button:has-text("Next")', { timeout: 3000 }).catch(() => {}); await p.waitForTimeout(1500); await snap(); }
    } else {
      const total = await p.evaluate(() => document.documentElement.scrollHeight);
      const n = Math.min(7, Math.ceil(total / H));
      for (let i = 0; i < n; i++) {
        await p.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), Math.min(i * H, total - H));
        await p.waitForTimeout(900);
        await snap();
      }
    }
    console.log(slug, tiles.length, "tiles");
    await ctx.close();
  }
  await b.close();
})();
