/* eslint-disable @typescript-eslint/no-require-imports */
/* Captures real screenshots of each sample template (embed mode, mobile viewport)
 * for the homepage gallery. Usage: node scripts/capture-previews.js [baseUrl]
 * Requires a running server (npm run build && npm start -p 3100) and Playwright + Pillow-free: writes PNGs; run scripts/convert-previews.py afterwards to produce WebP and delete PNGs. */
const { chromium } = require("playwright");
const fs = require("fs");
const BASE = process.argv[2] || "http://localhost:3100";
const OUT = "public/previews";
fs.mkdirSync(OUT, { recursive: true });
const PLAN = {
  "birthday-wonderland": { click: 'button[aria-label^="Tap to open"]', scrolls: [1.4, 4.2] },
  "royal-vows": { click: 'button[aria-label*="seal" i], button[aria-label*="invitation" i]', scrolls: [1.1, 2.6] },
  "sacred-beginnings": { click: 'button[aria-label^="Tap to enter"]', after: [], scrolls: [1.4, 3.4, 5.6] },
  "secret-celebration": { click: 'button[aria-label*="break the seal"]', after: ['button:has-text("Reveal without scratching")'], scrolls: [1.0, 2.6] },
  "under-the-stars": { click: 'button:has-text("Begin")', scrolls: [1.3, 3.0] },
  "little-memories": { click: 'button[aria-label*="open the scrapbook"]', after: ['button:has-text("Next")', 'button:has-text("Next")'], scrolls: [] },
  "will-you-be-mine": { click: 'button[aria-label^="Tap to open the letter"]', scrolls: [1.3, 3.2] },
  "my-favourite-human": { scrolls: [1.2, 2.6, 3.8] },
  "partners-in-crime": { scrolls: [1.2, 2.8, 4.6] },
  "sorry-my-favourite-person": { scrolls: [1.1, 2.2, 3.4] },
  "reasons-youre-special": { click: 'button[aria-label="Tap to open the gift"]', scrolls: [1.3, 2.6] },
  "little-birthday-surprise": { scrolls: [1.2, 2.8, 4.6] },
};
/* ONLY=slug1,slug2 limits the run (so unchanged templates keep their existing captures). */
const ONLY = (process.env.ONLY || "").split(",").filter(Boolean);
(async () => {
  const b = await chromium.launch();
  for (const [slug, plan] of Object.entries(PLAN)) {
    if (ONLY.length && !ONLY.includes(slug)) continue;
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const p = await ctx.newPage();
    await p.goto(`${BASE}/preview/${slug}?embed=1`, { waitUntil: "networkidle" });
    await p.waitForTimeout(1600);
    const shots = [];
    const snap = async (i) => {
      const buf = await p.screenshot({ type: "png" });
      fs.writeFileSync(`${OUT}/${slug}-${i}.png`, buf);
      shots.push(i);
    };
    await snap(1);
    if (plan.click) { try { await p.click(plan.click, { timeout: 3000 }); await p.waitForTimeout(1500); await snap(2); } catch { console.log("no click", slug); } }
    let n = shots.length;
    for (const sel of plan.after || []) { try { await p.click(sel, { timeout: 3000 }); await p.waitForTimeout(1500); await snap(++n); } catch { console.log("no after", slug, sel); } }
    for (const s of plan.scrolls) {
      await p.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), Math.round(844 * s));
      await p.waitForTimeout(1100);
      await snap(++n);
    }
    console.log(slug, shots.length, "shots");
    await ctx.close();
  }
  await b.close();
})();
