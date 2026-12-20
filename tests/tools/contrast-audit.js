/* eslint-disable @typescript-eslint/no-require-imports */
// Measures real rendered contrast of every visible button/link-button in every template.
// For each control: hide its text, screenshot the backdrop, take the median colour, compare with the text colour.
// Usage: BASE=http://localhost:3100 NODE_PATH=$(npm root -g) node tests/tools/contrast-audit.js [widths] [ids]
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3100";
const ALL = ["birthday-wonderland","royal-vows","sacred-beginnings","secret-celebration","under-the-stars","little-memories","will-you-be-mine","my-favourite-human","partners-in-crime","sorry-my-favourite-person","reasons-youre-special","little-birthday-surprise"];
const WIDTHS = (process.argv[2] || "390,1440").split(",").map(Number);
const IDS = process.argv[3] ? process.argv[3].split(",") : ALL;

const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { rgb: v.slice(0, 3), a: v[3] ?? 1 }; };

(async () => {
  const b = await chromium.launch(); const decoder = await b.newPage(); await decoder.setContent("<canvas id=c></canvas>");
  const median = (buf) => decoder.evaluate(async (data) => {
    const img = new Image(); img.src = "data:image/png;base64," + data; await img.decode();
    const c = document.getElementById("c"); c.width = img.width; c.height = img.height; const x = c.getContext("2d"); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, img.width, img.height).data; const ch = [[], [], []];
    for (let i = 0; i < d.length; i += 4) { ch[0].push(d[i]); ch[1].push(d[i + 1]); ch[2].push(d[i + 2]); }
    return ch.map((a) => a.sort((m, n) => m - n)[a.length >> 1]);
  }, buf.toString("base64"));
  let bad = 0, checked = 0;
  for (const w of WIDTHS) for (const id of IDS) {
    const p = await b.newPage({ viewport: { width: w, height: 800 }, reducedMotion: "reduce" });
    await p.goto(`${BASE}/preview/${id}?embed=1`, { waitUntil: "networkidle" }); await p.waitForTimeout(500);
    if (process.env.OPENED !== "0") { const g = p.locator("[data-intro-gate]").first(); if (await g.count()) { await g.click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(3800); } }
    const H = await p.evaluate(() => document.documentElement.scrollHeight); const done = new Set();
    for (let y = 0; y <= Math.max(0, H - 800) + 1; y += 500) {
      await p.evaluate((yy) => scrollTo({ top: yy, behavior: "instant" }), y); await p.waitForTimeout(200);
      const handles = await p.evaluateHandle(() => [...document.querySelectorAll("button,a.btn,[role=button]")].filter((e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 8 && r.height > 8 && r.top >= 0 && r.bottom <= innerHeight && s.visibility !== "hidden" && +s.opacity > 0.4 && !e.disabled && (e.textContent || "").trim().length > 0 && !e.closest("[aria-hidden=true]") && !e.querySelector("img,video,canvas"); }));
      const n = await handles.evaluate((a) => a.length);
      for (let i = 0; i < n; i++) {
        const el0 = (await handles.evaluateHandle((a, k) => a[k], i)).asElement(); if (!el0) continue;
        // sample the element that actually owns the text (a chip inside a big button has its own background)
        const el = (await el0.evaluateHandle((e) => [e, ...e.querySelectorAll("*")].find((n) => [...n.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) || e)).asElement();
        const info = await el.evaluate((e) => { const owner = [e, ...e.querySelectorAll("*")].find((n) => [...n.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) || e; const s = getComputedStyle(owner); const r = e.getBoundingClientRect(); return { key: (e.textContent || "").trim().slice(0, 28), color: s.color, size: parseFloat(s.fontSize), weight: +s.fontWeight, op: +s.opacity, x: Math.round(r.x), y: Math.round(r.y) }; });
        const k = id + w + info.key + info.x + info.y; if (done.has(k)) continue; done.add(k);
        await el.evaluate((e) => { e.__old = e.getAttribute("style") || ""; e.querySelectorAll("*").forEach((c) => c.style.setProperty("color", "transparent", "important")); e.style.setProperty("color", "transparent", "important"); e.style.setProperty("text-shadow", "none", "important"); e.style.setProperty("border-color", "transparent", "important"); });
        let shot; try { shot = await el.screenshot({ animations: "disabled", timeout: 3000 }); } catch { continue; }
        await el.evaluate((e) => { e.setAttribute("style", e.__old); e.querySelectorAll("*").forEach((c) => c.style.removeProperty("color")); });
        const bg = await median(shot); const fg = parse(info.color); if (!fg) continue;
        const fgc = fg.rgb.map((v, j) => Math.round(v * fg.a + bg[j] * (1 - fg.a)));
        const cr = ratio(fgc, bg); const large = info.size >= 24 || (info.size >= 18.66 && info.weight >= 700); const need = large ? 3 : 4.5;
        checked++;
        if (cr < need) { bad++; console.log(`LOW ${cr.toFixed(2)} (<${need}) ${id}@${w} "${info.key}" text rgb(${fgc}) on rgb(${bg})`); }
      }
    }
    await p.close();
  }
  await b.close(); console.log(`${checked} controls measured, ${bad} below threshold`); process.exit(bad ? 1 : 0);
})();
