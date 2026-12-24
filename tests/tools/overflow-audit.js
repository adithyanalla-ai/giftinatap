/* eslint-disable @typescript-eslint/no-require-imports, @typescript-eslint/no-unused-expressions */
/** Horizontal-overflow sweep: every public route and all 12 previews at every width in the brief, plus landscape phones.
 *  Usage: BASE=http://localhost:3100 NODE_PATH=$(npm root -g) node tests/tools/overflow-audit.js */
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3100";
const IDS = ["birthday-wonderland", "royal-vows", "sacred-beginnings", "secret-celebration", "under-the-stars", "little-memories", "will-you-be-mine", "my-favourite-human", "partners-in-crime", "sorry-my-favourite-person", "reasons-youre-special", "little-birthday-surprise"];
const ROUTES = ["/", "/packs", "/packs/wedding-story-pack", "/contact", "/support", "/faq", "/how-it-works", "/privacy", "/terms", "/refunds", "/account/sign-in", "/account/sign-up", "/create", "/create/partners-in-crime", ...IDS.map((i) => `/preview/${i}`)];
const SIZES = [[320, 640], [360, 740], [375, 812], [390, 844], [430, 932], [768, 1024], [1024, 768], [1280, 800], [1440, 900], [1920, 1080], [844, 390], [667, 375], [1366, 600]];
(async () => {
  const b = await chromium.launch(); let bad = 0, n = 0, missing = [];
  for (const [w, h] of SIZES) {
    const c = await b.newContext({ viewport: { width: w, height: h } }); const p = await c.newPage();
    for (const r of ROUTES) {
      const res = await p.goto(BASE + r, { waitUntil: "load" }).catch(() => null);
      if (!res || res.status() >= 400) { if (w === 320) missing.push(`${r} -> ${res ? res.status() : "no response"}`); continue; }
      await p.waitForTimeout(350); n++;
      const m = await p.evaluate(() => { const d = document.documentElement; let worst = null; for (const e of document.querySelectorAll("body *")) { const r = e.getBoundingClientRect(); if (r.width && r.right > innerWidth + 1 && getComputedStyle(e).position !== "fixed" && !e.closest("[aria-hidden=true]")) { worst = worst || `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 40)} right=${Math.round(r.right)}`; break; } } return { sw: d.scrollWidth, iw: innerWidth, worst }; });
      if (m.sw > m.iw + 1) { bad++; console.log(`OVERFLOW ${w}x${h} ${r} scrollWidth=${m.sw} > ${m.iw}  first offender: ${m.worst}`); }
    }
    await c.close();
  }
  if (missing.length) console.log("NOT FOUND (skipped):", missing.join(", "));
  console.log(`${n} page/width combinations checked, ${bad} with horizontal overflow`);
  await b.close(); process.exit(bad ? 1 : 0);
})();
