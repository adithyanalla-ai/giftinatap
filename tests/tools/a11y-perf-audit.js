/* eslint-disable @typescript-eslint/no-require-imports */
/** Lab-only audit (NOT field data): axe-core WCAG A/AA scan plus LCP, CLS, long tasks and image transfer
 *  under a desktop profile and a throttled mobile profile (4x CPU, ~1.6 Mbps / 150 ms RTT).
 *  Usage: BASE=http://localhost:3100 node tests/tools/a11y-perf-audit.js */
const { chromium } = require("playwright"); const fs = require("fs"); const path = require("path");
const BASE = process.env.BASE || "http://localhost:3100";
const AXE = fs.readFileSync(path.join(process.cwd(), "node_modules/axe-core/axe.min.js"), "utf8");
const IDS = ["birthday-wonderland", "royal-vows", "sacred-beginnings", "secret-celebration", "under-the-stars", "little-memories", "will-you-be-mine", "my-favourite-human", "partners-in-crime", "sorry-my-favourite-person", "reasons-youre-special", "little-birthday-surprise"];
const PAGES = ["/", "/packs", "/create/partners-in-crime", "/account/sign-in", "/contact", ...IDS.map((i) => `/preview/${i}?embed=1`)];
const PROFILES = { desktop: { vp: { width: 1440, height: 900 }, cpu: 1, net: null }, mobile: { vp: { width: 390, height: 844 }, cpu: 4, net: { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 } } };
(async () => {
  const b = await chromium.launch(); const axeAgg = {}; const rows = [];
  for (const [name, pr] of Object.entries(PROFILES)) for (const url of PAGES) {
    const c = await b.newContext({ viewport: pr.vp, isMobile: name === "mobile", hasTouch: name === "mobile" }); const p = await c.newPage(); const cdp = await c.newCDPSession(p);
    if (pr.cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: pr.cpu });
    if (pr.net) { await cdp.send("Network.enable"); await cdp.send("Network.emulateNetworkConditions", pr.net); }
    let img = 0; p.on("response", async (r) => { if (/image\//.test(r.headers()["content-type"] || "")) img += Number(r.headers()["content-length"] || 0); });
    await p.addInitScript(() => { window.__m = { lcp: 0, cls: 0, lt: 0 }; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true }); new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__m.cls += e.value; }).observe({ type: "layout-shift", buffered: true }); new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.lt += Math.max(0, e.duration - 50); }).observe({ type: "longtask", buffered: true }); });
    await p.goto(BASE + url, { waitUntil: "load", timeout: 90000 }); await p.waitForTimeout(2500);
    const m = await p.evaluate(() => window.__m);
    if (name === "desktop") { await p.evaluate(AXE); const r = await p.evaluate(() => axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] })); for (const v of r.violations) { const k = `${v.id} (${v.impact})`; (axeAgg[k] ||= { help: v.help, pages: new Set(), n: 0 }); axeAgg[k].pages.add(url.split("?")[0]); axeAgg[k].n += v.nodes.length; } }
    rows.push({ name, url, lcp: Math.round(m.lcp), cls: +m.cls.toFixed(3), blocking: Math.round(m.lt), imgKB: Math.round(img / 1024) });
    await c.close();
  }
  for (const r of rows) console.log(`${r.name.padEnd(7)} ${r.url.padEnd(44)} LCP ${String(r.lcp).padStart(5)}ms CLS ${r.cls} TBT~${String(r.blocking).padStart(4)}ms img ${r.imgKB}KB`);
  console.log("\nAXE violations (desktop):"); const ks = Object.keys(axeAgg); if (!ks.length) console.log("  none");
  for (const k of ks) console.log(`  ${k}: ${axeAgg[k].help} — ${axeAgg[k].n} nodes on ${[...axeAgg[k].pages].join(", ")}`);
  await b.close();
})();
