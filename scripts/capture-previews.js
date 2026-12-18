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
  "birthday-wonderland": { click: 'button[aria-label^="Tap to open"]', scrolls: [1.4, 2.6] },
  "royal-vows": { click: 'button[aria-label*="seal" i], button[aria-label*="invitation" i]', scrolls: [1.1, 2.2] },
  "sacred-beginnings": { click: 'button[aria-label*="doors" i], button[aria-label*="Open" i]', scrolls: [1.2, 2.4] },
  "secret-celebration": { click: 'button[aria-label^="Break the seal"]', after: ['button:has-text("Reveal without scratching")'], scrolls: [1.0, 2.0] },
  "under-the-stars": { click: 'button:has-text("Begin")', scrolls: [1.2, 2.2] },
  "little-memories": { click: 'button[aria-label^="Open the scrapbook"]', after: ['button:has-text("Next")', 'button:has-text("Next")'], scrolls: [] },
};
(async () => {
  const b = await chromium.launch();
  for (const [slug, plan] of Object.entries(PLAN)) {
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
    for (const sel of plan.after || []) { try { await p.click(sel, { timeout: 3000 }); await p.waitForTimeout(1500); await snap(++n); } catch (e) { console.log("no after", slug, sel); } }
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
