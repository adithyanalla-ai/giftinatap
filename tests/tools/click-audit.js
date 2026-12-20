/* eslint-disable @typescript-eslint/no-require-imports */
// Finds interactive controls whose centre point is covered by another element (decorative layers eating input).
// Usage: BASE=... NODE_PATH=$(npm root -g) node tests/tools/click-audit.js [widths]
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3100";
const IDS = ["birthday-wonderland","royal-vows","sacred-beginnings","secret-celebration","under-the-stars","little-memories","will-you-be-mine","my-favourite-human","partners-in-crime","sorry-my-favourite-person","reasons-youre-special","little-birthday-surprise"];
const WIDTHS = (process.argv[2] || "390,1440").split(",").map(Number);
function scan() {
  const out = [];
  const els = [...document.querySelectorAll("button,a[href],input,textarea,select,summary,[role=button],[tabindex='0']")];
  for (const e of els) {
    const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
    if (r.width < 8 || r.height < 8 || s.visibility === "hidden" || s.display === "none" || e.disabled || +s.opacity < 0.1 || e.closest("[inert],[aria-hidden=true]") || s.pointerEvents === "none") continue;
    if (e.matches("input.sr-only,.sr-only,.sr-only-focusable") || (e.type === "file")) continue;
    if (r.bottom < 0 || r.top > innerHeight) continue;
    for (const [fx, fy] of [[0.5, 0.5], [0.25, 0.5], [0.75, 0.5]]) {
      const x = r.left + r.width * fx, y = r.top + r.height * fy;
      if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue;
      const t = document.elementFromPoint(x, y);
      if (!t || t.tagName === "NEXTJS-PORTAL") continue; // the dev-only Next.js badge is not part of the product
      if (e.contains(t) || t.contains(e) || (e.labels && [...e.labels].some((l) => l.contains(t)))) continue;
      const lab = e.closest("label"); if (lab && lab.contains(t)) continue;
      // another interactive control on top is fine only if it is the fixed chrome (action bar); report it separately
      const chrome = t.closest("[data-testid=preview-action-bar],[data-testid=gate-nudge],dialog");
      out.push({ el: (e.textContent || e.getAttribute("aria-label") || e.tagName).trim().slice(0, 30), cover: t.tagName + "." + String(t.className).slice(0, 60), chrome: !!chrome });
      break;
    }
  }
  return out;
}
(async () => {
  const b = await chromium.launch(); let bad = 0, checked = 0;
  for (const w of WIDTHS) for (const id of IDS) {
    const p = await b.newPage({ viewport: { width: w, height: 800 } });
    await p.goto(`${BASE}/preview/${id}?embed=1`, { waitUntil: "networkidle" }); await p.waitForTimeout(500);
    const seen = new Map();
    const sweep = async () => { const H = await p.evaluate(() => document.documentElement.scrollHeight); for (let y = 0; y < H; y += 300) { await p.evaluate((v) => scrollTo({ top: v, behavior: "instant" }), y); await p.waitForTimeout(120); for (const o of await p.evaluate(scan)) seen.set(o.el + o.cover, o); checked++; } };
    await sweep(); // closed state
    if (await p.locator("[data-intro-gate]").count()) { await p.evaluate(() => document.querySelector("[data-intro-gate]").click()); await p.waitForTimeout(3800); await sweep(); }
    for (const o of seen.values()) { if (o.chrome) continue; bad++; console.log(`COVERED ${id}@${w}: "${o.el}" is under ${o.cover}`); }
    await p.close();
  }
  await b.close(); console.log(bad ? `${bad} covered controls` : `no covered controls (${checked} viewports swept)`); process.exit(bad ? 1 : 0);
})();
