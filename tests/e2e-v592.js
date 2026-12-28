// V5.9.2 SEO + CSRF checks against the production build (BASE) and the mock-auth build (MOCKAUTH). Plain HTTP, no browser.
const BASE = process.env.BASE || "http://localhost:3100";
const MOCKAUTH = process.env.MOCKAUTH || "http://localhost:3102";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const meta = (h, n) => (h.match(new RegExp(`<meta[^>]+name="${n}"[^>]+content="([^"]*)"`)) || h.match(new RegExp(`<meta[^>]+content="([^"]*)"[^>]+name="${n}"`)) || [])[1];
(async () => {
  const pub = ["/", "/contact", "/terms", "/privacy", "/refunds", "/data-deletion", "/report", "/digital-delivery", "/support-policy", "/media-privacy", "/cookies", "/preview/will-you-be-mine"];
  const titles = new Set(), descs = new Map();
  for (const p of pub) {
    const h = await (await fetch(BASE + p)).text();
    const t = (h.match(/<title>([^<]*)<\/title>/) || [])[1]; const d = meta(h, "description");
    ok(t, `${p} title`); ok(d && d.length > 40 && d.length < 200, `${p} description length`);
    ok(!titles.has(t), `${p} unique title`); titles.add(t);
    if (p !== "/preview/will-you-be-mine") { ok(!descs.has(d), `${p} description unique (dup of ${descs.get(d)})`); descs.set(d, p); }
    ok(/<link rel="canonical"/.test(h), `${p} canonical`);
    ok(!/robots" content="[^"]*noindex/.test(h) || p.startsWith("/preview"), `${p} indexable`);
    ok(!/@[a-z0-9-]+\.[a-z]{2,}/i.test(d || "") , `${p} no e-mail address in description`);
  }
  // legal pages: honest drafts, owner-pending markers visible, no invented business facts
  for (const p of ["/terms", "/privacy", "/refunds", "/data-deletion", "/digital-delivery", "/support-policy", "/media-privacy", "/cookies"]) {
    const h = await (await fetch(BASE + p)).text();
    ok(/not legally final/.test(h), `${p} is labelled as a draft`);
    ok(!/GSTIN?\s*:?\s*\d{2}[A-Z]{5}\d{4}|\+91[\s-]?\d{5}|within \d+ (days|hours)|24\/7/i.test(h), `${p} invents no GST number, phone, timeline or support hours`);
  }
  for (const p of ["/privacy", "/terms", "/refunds", "/data-deletion", "/digital-delivery", "/support-policy", "/media-privacy", "/cookies"]) ok(/data-testid="owner-pending"/.test(await (await fetch(BASE + p)).text()), `${p} shows an owner-to-confirm marker`);
  const ck = await (await fetch(BASE + "/cookies")).text();
  ok(/Optional measurement is not switched on/.test(ck), "cookies page says measurement is off when unconfigured");
  const home = await (await fetch(BASE + "/")).text();
  ok(!/consent-banner/.test(home), "no consent banner when measurement is not configured");
  ok(/href="\/cookies"/.test(home) && /href="\/digital-delivery"/.test(home), "footer links to the new policy pages");
  const prev = await (await fetch(BASE + "/preview/will-you-be-mine")).text();
  ok(/<h1[ >]/.test(prev), "preview has an h1");
  for (const p of ["/gifts", "/create", "/admin", "/account"]) {
    const r = await fetch(BASE + p, { redirect: "manual" }); const h = await r.text();
    ok(/noindex/.test(h) || r.status >= 300, `${p} noindex or redirect`);
  }
  const robots = await (await fetch(BASE + "/robots.txt")).text();
  for (const d of ["/g/", "/create/", "/admin", "/api/"]) ok(robots.includes("Disallow: " + d), `robots disallows ${d}`);
  const sm = await (await fetch(BASE + "/sitemap.xml")).text();
  ok(!/\/g\/|\/admin|\/create\//.test(sm), "sitemap lists no private URLs");
  // CSRF: cross-site POSTs are refused before any auth/logic
  for (const p of ["/api/account/delete", "/api/orders", "/api/gifts/00000000-0000-0000-0000-000000000000/publish", "/api/gifts/00000000-0000-0000-0000-000000000000/unpublish", "/api/media/00000000-0000-0000-0000-000000000000/verify"]) {
    const r = await fetch(MOCKAUTH + p, { method: "POST", headers: { origin: "https://evil.example", "content-type": "application/json" }, body: "{}" });
    ok(r.status === 403, `${p} cross-origin POST refused (got ${r.status})`);
    const r2 = await fetch(MOCKAUTH + p, { method: "POST", headers: { "sec-fetch-site": "cross-site", "content-type": "application/json" }, body: "{}" });
    ok(r2.status === 403, `${p} sec-fetch-site cross-site refused (got ${r2.status})`);
  }
  console.log(`e2e-v592: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
