/* eslint-disable @typescript-eslint/no-require-imports */
/* V6.0.2 Razorpay compliance e2e. Run: NODE_PATH=$(npm root -g) BASE=http://localhost:3100 node tests/e2e-v602.js */
const { chromium } = require("playwright");
const fs = require("fs");
const BASE = process.env.BASE || "http://localhost:3100";
const SHOTS = process.env.SHOTS || "/tmp/shots";
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL:", m); } };
const PRICES = { "birthday-wonderland": 179, "royal-vows": 299, "sacred-beginnings": 349, "secret-celebration": 149, "under-the-stars": 199, "little-memories": 199, "will-you-be-mine": 179, "my-favourite-human": 179, "partners-in-crime": 149, "sorry-my-favourite-person": 149, "reasons-youre-special": 149, "little-birthday-surprise": 149 };
(async () => {
  const b = await chromium.launch();
  for (const [label, vp] of [["desktop", { width: 1366, height: 900 }], ["mobile", { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: vp });
    const p = await ctx.newPage();
    const reqs = [];
    p.on("request", (r) => reqs.push(r.url()));
    // home
    await p.goto(BASE + "/", { waitUntil: "networkidle" });
    ok(await p.locator("h2", { hasText: "Personalised Digital Gifts for Every Special Moment" }).count() === 1, label + " home heading");
    const ps = p.locator("[data-testid=products-services]");
    ok(await ps.count() === 1, label + " products section");
    ok(/Create beautiful interactive digital gifts personalised with your photographs/.test(await ps.innerText()), label + " section copy");
    ok(/Nothing is shipped/.test(await ps.innerText()), label + " no-shipping statement");
    ok(await ps.locator("[data-testid=ps-availability]").count() === 1, label + " availability note");
    ok(await p.locator("[aria-label*=ound i], [data-testid*=sound i], [data-testid*=audio i]").count() === 0, label + " no speaker control");
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok(ov <= 0, label + " home overflow " + ov);
    const hdr = await p.evaluate(() => { const h = document.querySelector("header"); if (!h) return null; const r = h.getBoundingClientRect(); const kids = [...h.querySelectorAll("a,button")].map((e) => e.getBoundingClientRect()).filter((x) => x.width > 0); return { right: Math.max(...kids.map((k) => k.right)), vw: innerWidth, top: r.top, kids: kids.length }; });
    ok(hdr && hdr.right <= hdr.vw + 1, label + " header within viewport " + JSON.stringify(hdr));
    await p.screenshot({ path: `${SHOTS}/${label}-home.png` });
    await ps.screenshot({ path: `${SHOTS}/${label}-products-section.png` });
    // /create catalogue, no redirect
    const r1 = await p.goto(BASE + "/create", { waitUntil: "networkidle" });
    ok(r1.status() === 200 && p.url() === BASE + "/create", label + " /create no redirect " + p.url());
    ok(await p.locator("[data-testid=gift-card]").count() === 12, label + " 12 cards");
    for (const [id, rupees] of Object.entries(PRICES)) {
      const t = await p.locator(`[data-testid=gift-card][data-template="${id}"] [data-testid=gift-price]`).innerText();
      ok(t.replace(/[^\d]/g, "") === String(rupees), `${label} price ${id} ${t}`);
    }
    ok((await p.locator("img").evaluateAll((l) => l.filter((i) => i.complete && i.naturalWidth === 0).length)) === 0, label + " no broken images on /create");
    await p.screenshot({ path: `${SHOTS}/${label}-catalogue.png`, fullPage: label === "desktop" });
    // packs
    const r2 = await p.goto(BASE + "/packs", { waitUntil: "networkidle" });
    ok(r2.status() === 200 && p.url() === BASE + "/packs", label + " /packs no redirect");
    ok(await p.locator("[data-testid=pack-card]").count() === 6, label + " 6 pack cards");
    await p.screenshot({ path: `${SHOTS}/${label}-packs.png` });
    await p.goto(BASE + "/packs/birthday-love-pack", { waitUntil: "networkidle" });
    ok(await p.locator("[data-testid=pack-price]").count() === 1, label + " pack price");
    await p.screenshot({ path: `${SHOTS}/${label}-pack-page.png` });
    // product page
    await p.goto(BASE + "/products/royal-vows", { waitUntil: "networkidle" });
    const body = await p.locator("main").innerText();
    ok(/Royal Vows/i.test(body) && /₹299/.test(body), label + " product name+price");
    ok(/Delivery:/.test(body) && /Nothing is shipped/.test(body), label + " product delivery");
    ok(/What is included/.test(body) && /What you personalise/.test(body), label + " included/personalise");
    ok(await p.locator("a", { hasText: "Preview Experience" }).count() >= 1 && await p.locator("a", { hasText: "Make It Yours" }).count() >= 1, label + " CTAs");
    ok(await p.locator("script[type='application/ld+json']").count() >= 1, label + " JSON-LD");
    ok(await p.locator("link[rel=canonical]").getAttribute("href").then((h) => /\/products\/royal-vows$/.test(h)), label + " canonical");
    await p.screenshot({ path: `${SHOTS}/${label}-product-page.png`, fullPage: label === "desktop" });
    // static pages
    for (const pg of ["about", "contact", "terms", "privacy", "refunds", "digital-delivery", "media-privacy", "data-deletion"]) {
      const r = await p.goto(BASE + "/" + pg, { waitUntil: "networkidle" });
      ok(r.status() === 200 && p.url() === BASE + "/" + pg, label + " " + pg);
      if (pg === "contact") { ok(/connect@tapforsurprise\.com/.test(await p.locator("main").innerText()), "contact email"); }
      if (["contact", "digital-delivery", "terms", "about"].includes(pg)) await p.screenshot({ path: `${SHOTS}/${label}-${pg}.png` });
    }
    // footer links
    await p.goto(BASE + "/", { waitUntil: "networkidle" });
    for (const h of ["/about", "/contact", "/terms", "/privacy", "/refunds", "/digital-delivery", "/data-deletion", "/media-privacy", "/create", "/packs"]) ok(await p.locator(`footer a[href="${h}"]`).count() >= 1, label + " footer " + h);
    // studio without audio controls
    await p.goto(BASE + "/create/royal-vows", { waitUntil: "networkidle" });
    const studio = (await p.locator("body").innerText()).toLowerCase();
    ok(!/\b(music|soundtrack|voice message|record audio|mute|unmute|preview sound)\b/.test(studio), label + " studio has no audio wording");
    await p.screenshot({ path: `${SHOTS}/${label}-studio.png` });
    ok(!reqs.some((u) => /\.(mp3|m4a|wav|ogg|aac)(\?|$)/i.test(u)), label + " no audio requests");
    await ctx.close();
  }
  // redirect audit: only auth-gated routes redirect
  const ctx = await b.newContext(); const rq = ctx.request;
  for (const u of ["/", "/create", "/packs", "/about", "/products/royal-vows", "/preview/royal-vows", "/terms"]) {
    const r = await rq.get(BASE + u, { maxRedirects: 0 }); ok(r.status() === 200, "no redirect " + u + " " + r.status());
  }
  const sm = await (await rq.get(BASE + "/sitemap.xml")).text();
  for (const u of ["/create<", "/packs<", "/about<", "/products/royal-vows<"]) ok(sm.includes(u), "sitemap " + u);
  ok(!/vercel\.app/.test(sm), "sitemap no vercel.app");
  console.log(`v602: ${pass} pass, ${fail} fail`);
  await b.close(); process.exit(fail ? 1 : 0);
})();
