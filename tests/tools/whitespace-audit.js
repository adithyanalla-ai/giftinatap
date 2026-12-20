/* eslint-disable @typescript-eslint/no-require-imports */
// Finds tall stretches of a template with no visible content (text, image, control, character): "empty pastel acres".
// Usage: BASE=... NODE_PATH=$(npm root -g) node tests/tools/whitespace-audit.js [widths] [maxGapViewportFraction]
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3100";
const IDS = ["birthday-wonderland","royal-vows","sacred-beginnings","secret-celebration","under-the-stars","little-memories","will-you-be-mine","my-favourite-human","partners-in-crime","sorry-my-favourite-person","reasons-youre-special","little-birthday-surprise"];
const WIDTHS = (process.argv[2] || "390,1440").split(",").map(Number);
const MAXF = Number(process.argv[3] || 0.75);
function scan() {
  const els = [...document.querySelectorAll("h1,h2,h3,h4,p,button,a,img,video,canvas,svg,li,input,textarea,.char,[role=img],figure")].filter((e) => {
    const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
    if (r.width < 24 || r.height < 12 || s.visibility === "hidden" || +s.opacity < 0.2 || s.position === "fixed") return false;
    if (e.closest("[data-testid=preview-action-bar],[data-testid=action-bar-spacer],[aria-hidden=true],.sr-only")) return false;
    if (e.matches("p,h1,h2,h3,h4,li,a,button") && !(e.textContent || "").trim()) return false;
    return true;
  });
  const boxes = els.map((e) => { const r = e.getBoundingClientRect(); return [r.top + scrollY, r.bottom + scrollY]; }).sort((a, b) => a[0] - b[0]);
  const gaps = []; let end = 0;
  for (const [t, b] of boxes) { if (t - end > 0) gaps.push([end, t]); end = Math.max(end, b); }
  return { gaps, H: document.documentElement.scrollHeight };
}
(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const w of WIDTHS) for (const id of IDS) {
    const vh = w < 700 ? 800 : 900;
    const p = await b.newPage({ viewport: { width: w, height: vh }, reducedMotion: "reduce" });
    await p.goto(`${BASE}/preview/${id}?embed=1`, { waitUntil: "networkidle" }); await p.waitForTimeout(500);
    const g = p.locator("[data-intro-gate]").first(); if (await g.count()) { await g.click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(3500); }
    // scroll through so lazy/scroll-revealed content is present
    const H0 = await p.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < H0; y += 400) { await p.evaluate((v) => scrollTo({ top: v, behavior: "instant" }), y); await p.waitForTimeout(80); }
    const { gaps, H } = await p.evaluate(scan);
    const big = gaps.filter(([a, c]) => c - a > vh * MAXF);
    for (const [a, c] of big) { bad++; console.log(`GAP ${id}@${w}: ${Math.round(a)}-${Math.round(c)} (${Math.round(c - a)}px = ${((c - a) / vh).toFixed(2)} viewports) of ${H}`); }
    await p.close();
  }
  await b.close(); console.log(bad ? `${bad} empty stretches` : "no oversized empty stretches"); process.exit(bad ? 1 : 0);
})();
