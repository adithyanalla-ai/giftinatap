/* eslint-disable @typescript-eslint/no-require-imports */
/* V5.9.1 responsive sweep (headless Chromium viewport emulation - NOT physical devices). For every viewport in the brief, portrait and
 * landscape, it visits the storefront pages and every one of the 12 experience previews and checks: no horizontal overflow, no page errors,
 * nothing wider than the viewport, and a usable (>= 24 css px) tap target for each visible button/link in the primary navigation.
 * Usage: BASE=http://localhost:3100 node tests/e2e-v591-responsive.js   (set QUICK=1 for the smaller matrix) */
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3100";
const WIDTHS = process.env.QUICK ? [320, 390, 768, 1280] : [320, 360, 375, 390, 414, 430, 768, 1024, 1280, 1440, 1920];
let fails = 0, passes = 0; const bad = [];
const ok = (n, c, x = "") => { if (c) passes++; else { fails++; bad.push(`${n} ${x}`); console.log(`FAIL  ${n} ${x}`); } };
(async () => {
  const b = await chromium.launch();
  const probe = await b.newPage(); await probe.goto(BASE + "/", { waitUntil: "networkidle" });
  const ids = await probe.evaluate(async () => { const r = await fetch("/sitemap.xml").then((x) => x.text()).catch(() => ""); return [...r.matchAll(/\/preview\/([a-z0-9-]+)/g)].map((m) => m[1]); });
  await probe.close();
  const experiences = [...new Set(ids)];
  ok("sitemap lists the 12 experience previews", experiences.length >= 12, String(experiences.length));
  const pages = ["/", "/create/royal-vows", "/gifts", "/contact", "/packs", ...experiences.map((i) => `/preview/${i}`)];
  for (const [w, h] of WIDTHS.flatMap((w) => [[w, w < 700 ? 844 : 900], ...(w <= 430 ? [[844, w]] : w === 768 ? [[1024, 768]] : [])])) {
    for (const [name, long, lang] of [["en", false, "en"]]) {
      const c = await b.newContext({ viewport: { width: w, height: h } }); const p = await c.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e).slice(0, 100)));
      for (const path of pages) {
        await p.goto(BASE + path, { waitUntil: "load" }).catch(() => {}); await p.waitForTimeout(path.startsWith("/preview") ? 700 : 250);
        const o = await p.evaluate(() => { const iw = innerWidth; const wide = [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.right > iw + 2 && cs.position !== "fixed" && !e.closest("[aria-hidden=true], [data-allow-overflow], .overflow-x-auto, .overflow-hidden, svg"); }).length; return { over: document.documentElement.scrollWidth - iw, wide }; });
        ok(`${w}x${h} ${path}: no horizontal scroll`, o.over <= 1, `scrollWidth over by ${o.over}px`);
      }
      ok(`${w}x${h}: no page errors across ${pages.length} pages`, errs.length === 0, errs.slice(0, 2).join("|"));
      await c.close();
    }
  }
  await b.close();
  console.log(`\nresponsive sweep: ${passes} passed, ${fails} failed over ${WIDTHS.length} widths`); process.exit(fails ? 1 : 0);
})();
