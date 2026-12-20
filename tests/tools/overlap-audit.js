/* eslint-disable @typescript-eslint/no-require-imports */
// Scans every template (sample preview) for character artwork that covers headings, copy or controls.
// Usage: BASE=http://localhost:3100 NODE_PATH=$(npm root -g) node tests/tools/overlap-audit.js [widths]
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3100";
const IDS = ["birthday-wonderland","royal-vows","sacred-beginnings","secret-celebration","under-the-stars","little-memories","will-you-be-mine","my-favourite-human","partners-in-crime","sorry-my-favourite-person","reasons-youre-special","little-birthday-surprise"];
const WIDTHS = (process.argv[2] || "375,768,1440").split(",").map(Number);

/** Runs in the page: returns overlaps between character artwork and text/controls, in document coordinates. */
function scan() {
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 2 && r.height > 2 && s.visibility !== "hidden" && s.display !== "none" && +s.opacity > 0.05; };
  const arts = [...document.querySelectorAll(".char, [data-protect-art]")].filter(vis);
  const protectedEls = [...document.querySelectorAll("h1,h2,h3,h4,p,button,a,label,input,textarea,[role=button]")].filter((e) => vis(e) && (e.textContent || "").trim().length > 0 && !e.closest(".char") && !e.closest("[aria-hidden=true]") && getComputedStyle(e).position !== "fixed" && !e.closest("[data-testid=preview-action-bar],[data-testid=gate-nudge],[data-testid=nav]"));
  const out = [];
  for (const a of arts) {
    const ar = a.getBoundingClientRect();
    for (const t of protectedEls) {
      if (a.contains(t) || t.contains(a)) continue;
      const tr = t.getBoundingClientRect();
      const w = Math.min(ar.right, tr.right) - Math.max(ar.left, tr.left);
      const h = Math.min(ar.bottom, tr.bottom) - Math.max(ar.top, tr.top);
      if (w > 6 && h > 6) out.push({ art: (a.getAttribute("aria-label") || a.className).toString().slice(0, 30), el: t.tagName + ":" + (t.textContent || "").trim().slice(0, 30), w: Math.round(w), h: Math.round(h) });
    }
  }
  return out;
}

(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const w of WIDTHS) for (const id of IDS) {
    const p = await b.newPage({ viewport: { width: w, height: 800 } });
    await p.goto(`${BASE}/preview/${id}`, { waitUntil: "networkidle" }); await p.waitForTimeout(600);
    const H = await p.evaluate(() => document.documentElement.scrollHeight);
    const seen = new Map();
    for (let y = 0; y < H; y += 350) {
      await p.evaluate((yy) => scrollTo({ top: yy, behavior: "instant" }), y); await p.waitForTimeout(250);
      for (const o of await p.evaluate(scan)) seen.set(o.art + "|" + o.el, o);
    }
    for (const o of seen.values()) { bad++; console.log(`OVERLAP ${id}@${w}: ${o.art} x ${o.el} (${o.w}x${o.h})`); }
    await p.close();
  }
  await b.close(); console.log(bad ? `${bad} overlaps` : "no overlaps"); process.exit(bad ? 1 : 0);
})();
