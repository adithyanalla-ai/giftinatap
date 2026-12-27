/* eslint-disable @typescript-eslint/no-require-imports */
/* Lab metrics (NOT field/Core Web Vitals data): FCP, LCP, CLS and an approximate TBT (sum of long-task time beyond 50 ms) measured in headless
 * Chromium with 4x CPU slowdown, on a mobile viewport, median of N runs. Compare a baseline build and a candidate build on the same machine.
 * Usage: BASE=http://localhost:3100 RUNS=5 NODE_PATH=$(npm root -g) node tests/tools/lab-metrics.js */
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3100", RUNS = +(process.env.RUNS || 5);
const PAGES = (process.env.PAGES || "/,/preview/my-favourite-human,/preview/birthday-wonderland,/create/royal-vows").split(",");
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
(async () => {
  const b = await chromium.launch(); const out = {};
  for (const path of PAGES) {
    const runs = [];
    for (let i = 0; i < RUNS; i++) {
      const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const p = await c.newPage(); const cdp = await c.newCDPSession(p);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await p.addInitScript(() => { window.__m = { fcp: 0, lcp: 0, cls: 0, tbt: 0 }; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === "first-contentful-paint") window.__m.fcp = e.startTime; }).observe({ type: "paint", buffered: true }); new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true }); new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__m.cls += e.value; }).observe({ type: "layout-shift", buffered: true }); new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.tbt += Math.max(0, e.duration - 50); }).observe({ type: "longtask", buffered: true }); });
      await p.goto(BASE + path, { waitUntil: "load" }); await p.waitForTimeout(3000);
      runs.push(await p.evaluate(() => window.__m)); await c.close();
    }
    out[path] = Object.fromEntries(["fcp", "lcp", "cls", "tbt"].map((k) => [k, +med(runs.map((r) => r[k])).toFixed(k === "cls" ? 3 : 0)]));
  }
  await b.close(); console.log(JSON.stringify(out, null, 1));
})();
