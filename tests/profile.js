/* eslint-disable @typescript-eslint/no-require-imports */
/* Animation/performance profile (Playwright + Chrome DevTools Protocol).
 * Usage: BASE=http://localhost:3100 NODE_PATH=$(npm root -g) node tests/profile.js
 * NOTE: headless Chromium renders in software, so absolute frame times are pessimistic
 * compared with a phone GPU. Use the numbers to compare scenes and catch regressions. */
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3100";

async function metrics(cdp) {
  const { metrics } = await cdp.send("Performance.getMetrics");
  return Object.fromEntries(metrics.map((m) => [m.name, m.value]));
}
async function frames(p, ms) {
  return p.evaluate((ms) => new Promise((res) => {
    const t = []; let last = performance.now(); const end = last + ms;
    const tick = (n) => { t.push(n - last); last = n; if (n < end) requestAnimationFrame(tick); else res(t); };
    requestAnimationFrame(tick);
  }), ms);
}
const stat = (t) => { const s = [...t].sort((a, b) => a - b); const avg = t.reduce((a, b) => a + b, 0) / t.length; return { frames: t.length, avgMs: +avg.toFixed(1), p95Ms: +s[Math.floor(s.length * 0.95)].toFixed(1), maxMs: +s[s.length - 1].toFixed(1), over50ms: t.filter((x) => x > 50).length }; };

async function run(b, name, viewport, url, action, ms) {
  const ctx = await b.newContext({ viewport, isMobile: viewport.width < 500, hasTouch: viewport.width < 500 });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send("Performance.enable");
  let bytes = 0;
  p.on("response", async (r) => { const l = r.headers()["content-length"]; if (l) bytes += +l; });
  await p.goto(BASE + url, { waitUntil: "networkidle" });
  await p.waitForTimeout(500);
  const m0 = await metrics(cdp);
  const f = frames(p, ms);
  await action(p);
  const t = await f;
  const m1 = await metrics(cdp);
  console.log(JSON.stringify({ name, viewport: viewport.width + "x" + viewport.height, transferKB: Math.round(bytes / 1024), ...stat(t), layouts: m1.LayoutCount - m0.LayoutCount, styleRecalcs: m1.RecalcStyleCount - m0.RecalcStyleCount, scriptMs: Math.round((m1.ScriptDuration - m0.ScriptDuration) * 1000), heapMB: +(m1.JSHeapUsedSize / 1048576).toFixed(1) }));
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  const M = { width: 390, height: 844 }, D = { width: 1440, height: 900 };
  for (const vp of [M, D]) {
    await run(b, "wedding entrance opening", vp, "/preview/sacred-beginnings?embed=1", (p) => p.click('button[aria-label^="Tap to enter"]'), 3800);
    await run(b, "birthday unwrap", vp, "/preview/birthday-wonderland?embed=1", (p) => p.click('button[aria-label^="Tap to open"]'), 3000);
    await run(b, "envelope opening", vp, "/preview/royal-vows?embed=1", (p) => p.click('button[aria-label*="wax seal"]'), 3000);
    await run(b, "homepage scroll", vp, "/", async (p) => { for (let y = 0; y < 6000; y += 300) { await p.evaluate((y) => window.scrollTo(0, y), y); await p.waitForTimeout(40); } }, 2600);
  }
  // heap growth over repeated replays (leak check)
  const ctx = await b.newContext({ viewport: M });
  const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p); await cdp.send("Performance.enable");
  await p.goto(BASE + "/preview/sacred-beginnings?embed=1", { waitUntil: "networkidle" });
  const h0 = (await metrics(cdp)).JSHeapUsedSize;
  for (let i = 0; i < 8; i++) { await p.click('button[aria-label^="Tap to enter"]'); await p.waitForTimeout(3400); await p.click('button:has-text("Replay entrance")'); await p.waitForTimeout(300); }
  await cdp.send("HeapProfiler.collectGarbage");
  const h1 = (await metrics(cdp)).JSHeapUsedSize;
  console.log(JSON.stringify({ name: "8x wedding replay heap", startMB: +(h0 / 1048576).toFixed(1), endMB: +(h1 / 1048576).toFixed(1) }));
  await b.close();
})();
