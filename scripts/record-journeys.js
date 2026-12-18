/* eslint-disable @typescript-eslint/no-require-imports */
/* Records a phone-sized screen capture (webm) of each sample experience: open it, then scroll through to the end.
 * Usage: node scripts/record-journeys.js [baseUrl]  (needs a running production server) -> docs/recordings/<slug>.webm */
const { chromium } = require("playwright");
const fs = require("fs");
const BASE = process.argv[2] || "http://localhost:3100";
const PLAN = {
  "birthday-wonderland": "tap to open", "royal-vows": "skip the envelope", "sacred-beginnings": "tap to enter",
  "secret-celebration": "break the seal", "under-the-stars": "begin", "little-memories": "open the scrapbook",
};
(async () => {
  const b = await chromium.launch();
  for (const [slug, re] of Object.entries(PLAN)) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, recordVideo: { dir: "docs/recordings/tmp", size: { width: 390, height: 844 } } });
    const p = await ctx.newPage();
    await p.goto(`${BASE}/preview/${slug}?embed=1`, { waitUntil: "networkidle" });
    await p.waitForTimeout(1500);
    await p.evaluate((x) => { const r = new RegExp(x, "i"); [...document.querySelectorAll("button")].find((e) => r.test((e.getAttribute("aria-label") || "") + " " + e.textContent))?.click(); }, re);
    await p.waitForTimeout(slug === "secret-celebration" ? 1800 : 4200);
    if (slug === "secret-celebration") { await p.evaluate(() => [...document.querySelectorAll("button")].find((e) => /reveal without scratching/i.test(e.textContent || ""))?.click()); await p.waitForTimeout(2500); }
    if (slug === "little-memories") { for (let i = 0; i < 3; i++) { await p.evaluate(() => [...document.querySelectorAll("button")].find((e) => /^next$/i.test((e.textContent || "").trim()))?.click()); await p.waitForTimeout(1700); } }
    else {
      const H = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
      await p.evaluate(async (H) => { await new Promise((res) => { let y = 0; const f = () => { y += 5; scrollTo(0, y); if (y < H) requestAnimationFrame(f); else res(); }; f(); }); }, H);
    }
    await p.waitForTimeout(1200);
    const v = p.video();
    await ctx.close();
    fs.renameSync(await v.path(), `docs/recordings/${slug}.webm`);
    console.log(slug, Math.round(fs.statSync(`docs/recordings/${slug}.webm`).size / 1024), "KB");
  }
  fs.rmSync("docs/recordings/tmp", { recursive: true, force: true });
  await b.close();
})();
