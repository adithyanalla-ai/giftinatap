/* eslint-disable @typescript-eslint/no-require-imports */
/* Records the opening/tap interaction of each REAL sample experience as a short flip-book of screenshots:
 * .taps/<slug>-<n>.png -> (scripts/convert-taps.py) -> public/previews/<slug>-tap.webp + taps.json.
 * The homepage card plays this flip-book first (the tap), then the scrolling film.
 * Usage: node scripts/capture-taps.js [baseUrl]  (needs a running production server) */
const { chromium } = require("playwright");
const fs = require("fs");
const BASE = process.argv[2] || "http://localhost:3100";
const OUT = ".taps";
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const GATE = /skip the envelope|tap to open|tap to enter|break the seal|open the|begin|tap the wax|high five|tap to/i;
// act: a second real interaction after the opening (selector, then frames after it)
const PLAN = {
  "birthday-wonderland": { act: 'button[aria-label^="Pop balloon"]' },
  "royal-vows": {},
  "sacred-beginnings": { gap: [250, 900, 1800, 3200] },
  "secret-celebration": { act: 'button:has-text("Reveal without scratching")' },
  "under-the-stars": { gap: [300, 1200, 2400], act: 'button[aria-label*="antern"]' },
  "little-memories": { act: 'button:has-text("Next")' },
  "will-you-be-mine": { act: 'button[aria-label^="Tap to open the letter"]' },
  "my-favourite-human": { act: 'button[aria-label*="eason" i], button:has-text("Send a virtual hug")' },
  "partners-in-crime": { act: 'button:has-text("Share a snack"), button:has-text("Say cheese")' },
  "sorry-my-favourite-person": {},
  "reasons-youre-special": { act: 'button[aria-label^="Reveal reason"]' },
  "little-birthday-surprise": { act: 'button:has-text("Tap to open")' },
};
(async () => {
  const b = await chromium.launch();
  for (const [slug, plan] of Object.entries(PLAN)) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const p = await ctx.newPage();
    await p.goto(`${BASE}/preview/${slug}?embed=1`, { waitUntil: "networkidle" });
    await p.addStyleTag({ content: "[data-ribbon],details.fixed{display:none!important}" });
    await p.waitForTimeout(1200);
    let n = 0;
    const snap = async () => p.screenshot({ path: `${OUT}/${slug}-${n++}.png` });
    await snap();
    const clicked = await p.evaluate((re) => { const r = new RegExp(re, "i"); const x = [...document.querySelectorAll("button")].find((e) => r.test((e.getAttribute("aria-label") || "") + e.textContent)); if (x) { x.click(); return true; } return false; }, GATE.source);
    for (const ms of plan.gap || [250, 800, 1600, 3000]) { await p.waitForTimeout(ms - (plan._t || 0)); plan._t = ms; await snap(); }
    plan._t = 0;
    if (plan.act) {
      const el = p.locator(plan.act).first();
      if (await el.count()) {
        await el.scrollIntoViewIfNeeded().catch(() => {}); await p.waitForTimeout(700);
        await snap();
        await el.click({ force: true, timeout: 3000 }).catch(() => {});
        await p.waitForTimeout(220); await snap(); await p.waitForTimeout(900); await snap();
      } else console.log("no act", slug);
    }
    console.log(slug, n, "frames", clicked ? "" : "(no gate)");
    await ctx.close();
  }
  await b.close();
})();
