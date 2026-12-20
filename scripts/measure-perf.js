/* eslint-disable @typescript-eslint/no-require-imports, @typescript-eslint/no-unused-vars */
// Lab performance measurement (localhost, headless Chromium). Usage: node scripts/measure-perf.js [baseUrl]
const { chromium } = require("playwright");
const base = process.argv[2] || "http://localhost:3100";
const routes = ["/", "/preview/royal-vows", "/preview/under-the-stars", "/studio", "/gifts"];
const profiles = {
  desktop: { viewport: { width: 1440, height: 900 }, cpu: 1, net: null },
  mobile4x: { viewport: { width: 390, height: 844 }, mobile: true, cpu: 4, net: { latency: 150, down: (1.6 * 1024 * 1024) / 8, up: (750 * 1024) / 8 } },
};
(async () => {
  const browser = await chromium.launch();
  const out = [];
  for (const [pname, p] of Object.entries(profiles)) {
    const ctx = await browser.newContext({ viewport: p.viewport, isMobile: !!p.mobile, hasTouch: !!p.mobile });
    for (const r of routes) for (const cache of ["cold", "warm"]) {
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Network.enable");
      if (cache === "cold") await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
      if (p.cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: p.cpu });
      if (p.net) await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: p.net.latency, downloadThroughput: p.net.down, uploadThroughput: p.net.up });
      let bytes = 0, js = 0;
      cdp.on("Network.loadingFinished", (e) => { bytes += e.encodedDataLength; });
      cdp.on("Network.responseReceived", (e) => { if (/javascript/.test(e.response.mimeType)) js += 1; });
      await page.addInitScript(() => {
        window.__m = { lcp: 0, cls: 0, tbt: 0 };
        new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
        new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__m.cls += e.value; }).observe({ type: "layout-shift", buffered: true });
        new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.duration > 50) window.__m.tbt += e.duration - 50; }).observe({ type: "longtask", buffered: true });
      });
      if (cache === "warm") { await page.goto(base + r, { waitUntil: "networkidle" }); }
      bytes = 0;
      await page.goto(base + r, { waitUntil: "networkidle" });
      await page.waitForTimeout(1500);
      const m = await page.evaluate(() => window.__m);
      out.push({ profile: pname, route: r, cache, lcp: Math.round(m.lcp), cls: +m.cls.toFixed(4), tbt: Math.round(m.tbt), kb: Math.round(bytes / 1024) });
      await page.close();
    }
    await ctx.close();
  }
  await browser.close();
  console.table(out);
  require("fs").writeFileSync(process.argv[3] || "perf.json", JSON.stringify(out, null, 1));
})();
