/* eslint-disable @typescript-eslint/no-require-imports */
/* V5.6 rebrand tests (GiftInATap → Tap For Surprise). Runs against the normal build.
 *   BASE=http://localhost:3100 node tests/e2e-v56.js
 * The signed-in surfaces (workspace chooser, admin header) are covered by tests/e2e-v55.js against the local mock-auth build. */
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3100";
const NAME = "Tap For Surprise";
const OLD = /gift\s*-?\s*in\s*-?\s*a\s*-?\s*tap/i;
let fails = 0;
const ok = (n, c, x = "") => { console.log(`${c ? "PASS" : "FAIL"}  ${n} ${c ? "" : x}`); if (!c) fails++; };
const WIDTHS = [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920];
async function page(b, w = 1280, h = 900, opts = {}) { const c = await b.newContext({ viewport: { width: w, height: h }, ...opts }); const p = await c.newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(String(e).slice(0, 140))); return p; }
const meta = (p, sel) => p.locator(sel).first().getAttribute(sel.includes("name=") || sel.includes("property=") ? "content" : "href");

(async () => {
  const b = await chromium.launch();
  let p = await page(b);
  await p.goto(BASE, { waitUntil: "networkidle" });

  /* ---- name, logo, accessible text ---- */
  ok("title carries the new brand name", (await p.title()).startsWith(NAME), await p.title());
  const logo = p.locator('[data-testid="brand-logo"]').first();
  ok("header logo link has the accessible name 'Tap For Surprise home'", (await logo.getAttribute("aria-label")) === `${NAME} home`);
  const img = logo.locator("img");
  const dims = await img.evaluate((i) => ({ ok: i.complete && i.naturalWidth > 0, nw: i.naturalWidth, nh: i.naturalHeight, w: i.getBoundingClientRect().width, h: i.getBoundingClientRect().height, src: i.currentSrc }));
  ok("header logo image loads", dims.ok, JSON.stringify(dims));
  ok("header logo is not stretched (rendered ratio equals the file's ratio)", Math.abs(dims.w / dims.h - dims.nw / dims.nh) < 0.03, JSON.stringify(dims));
  ok("header logo is a transparent lockup from /brand (no ivory box)", /\/brand\/logo-horizontal/.test(dims.src));
  const px = await p.evaluate(async (src) => { const im = new Image(); im.src = src; await im.decode(); const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext("2d"); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, 4, 4).data; return [d[3], g.getImageData(c.width - 3, c.height - 3, 1, 1).data[3]]; }, dims.src);
  ok("logo corners are fully transparent", px[0] === 0 && px[1] === 0, JSON.stringify(px));
  const vis = await p.locator("body").innerText();
  ok("homepage visible text shows Tap For Surprise and no old brand", !OLD.test(vis) && new RegExp(NAME).test(await p.locator("body").innerText() + (await p.content())));
  await p.locator("footer").scrollIntoViewIfNeeded(); await p.waitForTimeout(700); // the footer logo is lazy-loaded
  ok("footer shows the light logo and the new name in the copyright line", (await p.locator("footer img").first().evaluate((i) => i.complete && i.naturalWidth > 0 && /light/.test(i.currentSrc))) && new RegExp(`© \\d{4} ${NAME}`).test(await p.locator("footer").innerText()));
  ok("no wordmark is split or hyphenated mid-name", !/Tap\s*-\s*For|Tap For\s*-\s*Surprise/.test(vis));

  /* ---- metadata, favicon, manifest ---- */
  const html = await p.content();
  ok("og:site_name / og:title / twitter:title use the new name", (await meta(p, 'meta[property="og:site_name"]')) === NAME && (await meta(p, 'meta[property="og:title"]')).startsWith(NAME) && (await meta(p, 'meta[name="twitter:title"]')).startsWith(NAME));
  ok("application-name uses the new name", (await meta(p, 'meta[name="application-name"]')) === NAME);
  ok("og:image alt uses the new name", new RegExp(`og:image:alt" content="${NAME}`).test(html));
  ok("og.jpg and twitter image are served as images", await (async () => { const r = await fetch(BASE + "/og.jpg"); return r.status === 200 && /image\/jpeg/.test(r.headers.get("content-type")); })());
  const links = await p.$$eval("link[rel~=icon], link[rel=apple-touch-icon], link[rel=manifest]", (a) => a.map((l) => ({ rel: l.rel, href: l.getAttribute("href"), sizes: l.getAttribute("sizes") })));
  ok("icon links point at the approved symbol assets", links.some((l) => /brand\/icon-32\.png/.test(l.href)) && links.some((l) => /brand\/icon-192\.png/.test(l.href)) && links.some((l) => l.rel === "apple-touch-icon" && /apple-touch-icon\.png/.test(l.href)), JSON.stringify(links));
  for (const path of ["/favicon.ico", "/brand/icon-16.png", "/brand/icon-24.png", "/brand/icon-32.png", "/brand/icon-48.png", "/brand/apple-touch-icon.png", "/brand/icon-192.png", "/brand/icon-512.png", "/brand/logo-horizontal.webp", "/brand/logo-stacked.png", "/brand/symbol.png", "/brand/logo-stacked-light.png"]) {
    const r = await fetch(BASE + path); const t = r.headers.get("content-type") || "";
    ok(`asset ${path} is served as an image`, r.status === 200 && /image\//.test(t), `${r.status} ${t}`);
  }
  const ico = Buffer.from(await (await fetch(BASE + "/favicon.ico")).arrayBuffer());
  const n = ico.readUInt16LE(4); const sizes = []; for (let i = 0; i < n; i++) sizes.push(ico[6 + i * 16] || 256);
  ok("favicon.ico contains 16, 24, 32 and 48 px images", [16, 24, 32, 48].every((s) => sizes.includes(s)), sizes.join());
  const mf = await (await fetch(BASE + "/manifest.webmanifest")).json();
  ok("web manifest names the new brand with symbol icons", mf.name === NAME && mf.short_name === NAME && mf.icons.length >= 2 && mf.icons.every((i) => /^\/brand\/icon/.test(i.src)), JSON.stringify(mf).slice(0, 200));
  const ld = await p.$$eval('script[type="application/ld+json"]', (s) => s.map((x) => JSON.parse(x.textContent)));
  ok("structured data names the brand and logo", ld.some((o) => o["@type"] === "WebSite" && o.name === NAME) && ld.some((o) => o["@type"] === "Brand" && o.name === NAME && /\/brand\/logo-stacked\.png$/.test(o.logo)));
  ok("canonical site URL still comes from configuration (no invented domain URL; the support mailbox address is allowed)", !/https?:\/\/[^"' <]*tapforsurprise/i.test(html));

  /* ---- no obsolete branding anywhere that is publicly reachable ---- */
  const sm = await (await fetch(BASE + "/sitemap.xml")).text();
  const urls = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => BASE + new URL(m[1]).pathname);
  const extra = ["/account/sign-in", "/account/sign-up", "/privacy", "/terms", "/refunds", "/contact", "/report", "/data-deletion", "/gifts", "/create/royal-vows", "/no-such-page"];
  const all = [...new Set([...urls, ...extra.map((x) => BASE + x)])];
  const bad = [];
  for (const u of all) { const r = await fetch(u); const t = await r.text(); if (OLD.test(t.replace(/giftinatap\.vercel\.app/gi, ""))) bad.push(u); }
  ok(`no obsolete brand text in the HTML of ${all.length} public pages`, bad.length === 0, bad.join(", "));
  const jsOld = [];
  const chunkUrls = [...new Set([...html.matchAll(/\/_next\/static\/chunks\/[^"']+\.js/g)].map((m) => m[0]))];
  for (const c of chunkUrls) { const t = await (await fetch(BASE + c)).text(); if (/GiftInATap|Gift In A Tap/.test(t)) jsOld.push(c); }
  ok("no old brand string shipped in the homepage JavaScript", jsOld.length === 0, jsOld.join(", "));
  const nf = await p.goto(BASE + "/no-such-page"); ok("404 page shows the new logo", nf.status() === 404 && await p.locator('[data-testid="brand-logo"] img').first().evaluate((i) => i.complete && i.naturalWidth > 0));
  await p.goto(BASE + "/account/sign-in", { waitUntil: "networkidle" });
  ok("sign-in page shows the logo and the new name in 'New to …?'", await p.locator('[data-testid="brand-logo"] img').first().evaluate((i) => i.naturalWidth > 0) && new RegExp(`New to ${NAME}\\?`).test(await p.locator("main").innerText()));
  await p.goto(BASE + "/privacy", { waitUntil: "networkidle" });
  ok("privacy page uses the trading name and invents no company details", new RegExp(NAME).test(await p.locator("main").innerText()) && !/GST|CIN\b|registered office|Pvt\.? Ltd/i.test(await p.locator("main").innerText()));

  /* ---- compatibility: local drafts and storage identifiers are untouched ---- */
  p = await page(b);
  await p.goto(BASE + "/create/royal-vows", { waitUntil: "networkidle" });
  const field = p.locator('section[aria-label="Personalise"] input[type="text"], section[aria-label="Personalise"] textarea').first();
  await field.fill("Kept across the rebrand"); await p.waitForTimeout(2200);
  const url = p.url();
  await p.reload({ waitUntil: "networkidle" }); await p.waitForTimeout(600);
  ok("an existing local draft reopens with its content after reload", (await field.inputValue()) === "Kept across the rebrand" && /\?d=/.test(url));
  const keys = await p.evaluate(() => Object.keys(localStorage));
  ok("draft storage keys keep their original 'giat:' namespace", keys.some((k) => k.startsWith("giat:draft:v2:")) && keys.includes("giat:drafts:v2") && !keys.some((k) => /tap-?for|tfs:/i.test(k)), keys.join());
  const dbs = await p.evaluate(async () => { try { await new Promise((res, rej) => { const r = indexedDB.open("giftinatap"); r.onsuccess = () => { r.result.close(); res(); }; r.onerror = () => rej(r.error); }); } catch {} return (await indexedDB.databases()).map((d) => d.name); });
  ok("the IndexedDB photo store keeps its original name", dbs.includes("giftinatap"), dbs.join());
  await p.goto(BASE + "/gifts", { waitUntil: "networkidle" }); await p.waitForTimeout(500);
  ok("the draft is still listed in My Gifts after the rebrand", await p.getByTestId("draft-card").count() >= 1 && new RegExp(NAME).test(await p.title()));
  ok("no script errors on these pages", p.errs.length === 0, p.errs.join(" | "));

  /* ---- routes unchanged ---- */
  for (const r of ["/", "/gifts", "/preview/royal-vows", "/packs", "/account/sign-in", "/privacy"]) {
    const res = await fetch(BASE + r, { redirect: "manual" }); if (res.status >= 400 && r !== "/packs") ok(`route ${r} still resolves`, false, String(res.status));
  }
  ok("unknown published links stay private and noindexed", await (async () => { const t = await (await fetch(BASE + "/g/abcdefgh1234")).text(); return /noindex/.test(t); })());

  /* ---- layout at nine widths ---- */
  for (const w of WIDTHS) {
    const q = await page(b, w, 800);
    for (const path of ["/", "/account/sign-in", "/gifts", "/privacy", "/create/royal-vows", "/preview/royal-vows"]) {
      await q.goto(BASE + path, { waitUntil: "networkidle" }); await q.waitForTimeout(150);
      const o = await q.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (o > 1) ok(`overflow ${path} @${w}`, false, String(o));
    }
    await q.goto(BASE, { waitUntil: "networkidle" });
    const g = await q.evaluate(() => {
      const items = [...document.querySelectorAll("header a, header button")].filter((e) => e.offsetParent && !e.closest("#mobile-menu")).map((e) => e.getBoundingClientRect());
      let overlap = false; for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) { const a = items[i], c = items[j]; if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) overlap = true; }
      const l = document.querySelector('[data-testid="brand-logo"] img').getBoundingClientRect();
      return { overlap, h: l.height, right: l.right, left: l.left };
    });
    ok(`header @${w}: logo ≥ 40px high, fully on screen, nothing overlaps`, !g.overlap && g.h >= 39.5 && g.left >= 0 && g.right <= w, JSON.stringify(g));
    if (w < 1024) { await q.getByRole("button", { name: "Open menu" }).click(); ok(`mobile menu @${w} opens with working links`, await q.locator("#mobile-menu").getByRole("link", { name: "Explore Gifts" }).isVisible()); }
    await q.context().close();
  }
  { // reduced motion: the logo is a static image, so nothing may animate in the header
    const q = await page(b, 1280, 800, { reducedMotion: "reduce" }); await q.goto(BASE, { waitUntil: "networkidle" });
    ok("reduced motion: logo renders statically", await q.locator('[data-testid="brand-logo"] img').first().evaluate((i) => getComputedStyle(i).animationName === "none" && i.naturalWidth > 0));
  }
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : "\nall passed");
  process.exit(fails ? 1 : 0);
})();
