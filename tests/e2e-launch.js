/* eslint-disable @typescript-eslint/no-require-imports */
/* Launch-readiness tests: drafts, dashboard, account, publishing, recipient states, admin protection,
 * unconfigured APIs, audio gating, FAQ/footer, SEO, responsive widths, reduced motion.
 * Usage: BASE=http://localhost:3100 (started with DEMO_FIXTURES=true) LOCKED=http://localhost:3101 (no fixtures)
 *        node tests/e2e-launch.js  -- needs production servers and global Playwright. */
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3100";
const LOCKED = process.env.LOCKED || "http://localhost:3101";
let fails = 0;
const ok = (n, c, x = "") => { console.log(`${c ? "PASS" : "FAIL"}  ${n} ${x}`); if (!c) fails++; };
const SLUGS = ["birthday-wonderland", "royal-vows", "sacred-beginnings", "secret-celebration", "under-the-stars", "little-memories", "will-you-be-mine", "my-favourite-human", "partners-in-crime", "sorry-my-favourite-person", "reasons-youre-special", "little-birthday-surprise"];
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

async function page(b, o = {}) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, ...o });
  const p = await ctx.newPage(); p.errs = [];
  p.on("pageerror", (e) => p.errs.push(e.message));
  return p;
}

(async () => {
  const b = await chromium.launch();
  let p;

  // ---- Homepage: FAQ, footer, SEO ----
  p = await page(b);
  await p.goto(BASE, { waitUntil: "networkidle" });
  ok("faq: twelve questions (commercial model included)", await p.locator("#faq details").count() === 12);
  const first = p.locator("#faq details").first();
  await first.locator("summary").focus(); await p.keyboard.press("Enter");
  ok("faq: keyboard toggles an answer", await first.evaluate((d) => d.open));
  for (const [name, href] of [["Refunds and cancellation", "/refunds"], ["Support", "/contact"], ["Report content", "/report"], ["Data deletion", "/data-deletion"], ["Privacy Policy", "/privacy"], ["Terms of Service", "/terms"]]) {
    ok(`footer: ${name} link`, await p.locator(`footer a[href="${href}"]`).count() >= 1);
  }
  ok("footer: no invented contact details", (await p.locator("footer").innerText()).includes("pending") || (await p.locator('footer a[href^="mailto:"]').count()) > 0);
  const ld = await p.locator('script[type="application/ld+json"]').first().textContent();
  ok("seo: JSON-LD has no ratings or reviews", !/aggregateRating|review/i.test(ld));
  const robots = await (await p.request.get(`${BASE}/robots.txt`)).text();
  ok("seo: robots disallows private areas", ["/create/", "/g/", "/admin", "/gifts", "/account", "/orders", "/api/"].every((x) => robots.includes(x)));
  const sm = await (await p.request.get(`${BASE}/sitemap.xml`)).text();
  ok("seo: sitemap lists 12 previews and no private routes", (sm.match(/\/preview\//g) || []).length === 12 && !/\/(admin|gifts|account|create|g)\//.test(sm));

  // ---- Audio: nothing starts before a gesture ----
  p = await page(b);
  await p.addInitScript(() => { window.__ac = 0; const A = window.AudioContext; if (A) window.AudioContext = class extends A { constructor(...a) { super(...a); window.__ac++; } }; });
  await p.goto(`${BASE}/preview/birthday-wonderland`, { waitUntil: "networkidle" }); await p.waitForTimeout(800);
  ok("audio: no AudioContext before a gesture", (await p.evaluate(() => window.__ac)) === 0);
  await p.getByRole("button", { name: "Music and volume" }).click();
  ok("audio: music is disabled while sound is off", await p.getByTestId("music-toggle").isDisabled());
  await p.getByTestId("bar-sound").click(); await p.waitForTimeout(500);
  await p.getByTestId("music-toggle").click(); await p.waitForTimeout(400);
  ok("audio: music plays only after sound is turned on", await p.getByRole("button", { name: "Pause music" }).count() === 1);
  await p.getByRole("button", { name: "Pause music" }).click();
  ok("audio: pause works", await p.getByRole("button", { name: "Play music" }).count() === 1);
  ok("audio: volume slider present", await p.getByRole("slider", { name: "Volume" }).count() === 1);

  // ---- Studio -> drafts -> dashboard ----
  p = await page(b);
  await p.goto(`${BASE}/create/royal-vows`, { waitUntil: "networkidle" }); await p.waitForTimeout(1000);
  ok("studio: guided steps listed", await p.locator('ol[aria-label="Steps"] li').count() >= 4);
  await p.getByRole("button", { name: /Details/ }).first().click();
  await p.getByLabel(/Recipient name|Bride|Partner/).first().fill("हिंदी तेलుగు Zoya").catch(() => {});
  await p.waitForTimeout(2200);
  ok("studio: autosave status announced", /saved/i.test(await p.locator('[role=status]').allInnerTexts().then((a) => a.join(" "))));
  await p.getByRole("button", { name: /Photographs/ }).first().click();
  await p.locator('input[type=file][aria-label="Add photos"]').setInputFiles([{ name: "a.png", mimeType: "image/png", buffer: PNG }, { name: "b.png", mimeType: "image/png", buffer: PNG }]); await p.waitForTimeout(1200);
  ok("photos: multiple files added and labelled as local", (await p.getByText("Your photo, stored on this device only").count()) >= 2);
  await p.locator('input[type=file][aria-label="Add photos"]').setInputFiles({ name: "bad.txt", mimeType: "text/plain", buffer: Buffer.from("x") }); await p.waitForTimeout(500);
  ok("photos: unsupported format is refused with a message", /Please choose a JPG, PNG or WebP image/.test(await p.locator("body").innerText()));
  await p.goto(`${BASE}/gifts`, { waitUntil: "networkidle" }); await p.waitForTimeout(800);
  ok("dashboard: draft listed", await p.getByText(/Royal Vows/).count() >= 1);
  ok("dashboard: local-only notice", /this device|this browser/i.test(await p.locator("main").innerText()));
  await p.getByRole("button", { name: "Duplicate" }).first().click(); await p.waitForTimeout(800);
  const count = async () => p.getByRole("button", { name: "Duplicate" }).count();
  ok("dashboard: duplicate creates a second draft", await count() === 2);
  await p.getByRole("button", { name: "Rename" }).first().click(); await p.locator('input[id^="rn-"]').first().fill("My renamed gift"); await p.getByRole("button", { name: "Save", exact: true }).click(); await p.waitForTimeout(500);
  ok("dashboard: rename", await p.getByText("My renamed gift").count() >= 1);
  await p.getByRole("button", { name: "Delete" }).first().click(); await p.waitForTimeout(300);
  ok("dashboard: delete asks for confirmation", await p.getByRole("dialog").count() === 1);
  await p.getByRole("button", { name: "Cancel" }).click(); ok("dashboard: cancel keeps draft", await count() === 2);
  await p.getByRole("button", { name: "Delete" }).first().click(); await p.getByRole("button", { name: "Delete draft" }).click(); await p.waitForTimeout(600);
  ok("dashboard: confirmed delete removes it", await count() === 1);
  await p.getByRole("tab", { name: /Published/ }).click();
  ok("dashboard: published tab is honestly empty", /no published|nothing|not published|unavailable/i.test(await p.locator("main").innerText()));

  // ---- Account ----
  for (const path of ["sign-in", "sign-up", "verify-email", "forgot-password", "reset-password", "settings"]) {
    p = await page(b); const r = await p.goto(`${BASE}/account/${path}`, { waitUntil: "networkidle" });
    ok(`account: ${path} renders`, r.status() === 200 && await p.locator("h1").count() === 1);
  }
  p = await page(b); await p.goto(`${BASE}/account/sign-in`, { waitUntil: "networkidle" });
  await p.locator("form button[type=submit]").click(); await p.waitForTimeout(300);
  ok("account: empty form is validated", await p.locator('[aria-invalid="true"]').count() >= 1);
  await p.getByLabel(/email/i).fill("a@example.com"); await p.locator('input[type=password]').first().fill("a-long-enough-password"); await p.locator("form button[type=submit]").click(); await p.waitForTimeout(500);
  ok("account: unconfigured auth is stated, no fake sign-in", /not (yet )?(available|switched on|configured|set up)|unavailable/i.test(await p.locator("main").innerText()));
  ok("account: password not persisted", !(await p.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }))).includes("a-long-enough-password"));

  // ---- Publish flow: never fakes success ----
  p = await page(b); await p.goto(`${BASE}/create/royal-vows/publish`, { waitUntil: "networkidle" }); await p.waitForTimeout(800);
  ok("publish: confirm disabled until checked", await p.getByRole("button", { name: "Confirm and publish" }).isDisabled());
  await p.getByRole("button", { name: "Check my gift" }).click(); await p.waitForTimeout(600);
  if (await p.getByRole("button", { name: "Confirm and publish" }).isEnabled()) { await p.getByRole("button", { name: "Confirm and publish" }).click(); await p.waitForTimeout(600); }
  const pubText = await p.locator("main").innerText();
  ok("publish: no success claimed and no share link", !/is live|published successfully|congratulations/i.test(pubText) && !(await p.locator('a[href*="/g/"]').count()));

  // ---- Recipient route ----
  const expect = { fixturepub0001: null, fixtureoff0001: "unpublished", fixturedel0001: "deleted", fixtureexp0001: "expired", "bad!": "invalid", nonexistent01: "not_found" };
  for (const [slug, state] of Object.entries(expect)) {
    p = await page(b); const r = await p.goto(`${BASE}/g/${encodeURIComponent(slug)}`, { waitUntil: "networkidle" }); await p.waitForTimeout(500);
    if (state === null) ok("recipient: published fixture renders, no editor chrome", r.status() === 200 && await p.locator("[data-gift-state]").count() === 0 && !/Sample art|Back to editing/.test(await p.locator("body").innerText()));
    else ok(`recipient: ${slug} -> ${state}`, (await p.locator("[data-gift-state]").getAttribute("data-gift-state").catch(() => null)) === state);
  }
  p = await page(b); await p.goto(`${BASE}/g/fixturepub0001`);
  ok("recipient: noindex", /noindex/.test(await p.locator('meta[name=robots]').getAttribute("content")));

  // ---- Demo screens and admin: shown with fixtures, hidden without ----
  for (const path of ["/demo/share", "/demo/orders", "/demo/checkout", "/admin/overview", "/admin/orders"]) {
    p = await page(b); const r = await p.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
    ok(`demo: ${path} renders with fixtures`, r.status() === 200 && /demonstration|fixture/i.test(await p.locator("body").innerText()));
    const l = await p.request.get(`${LOCKED}${path}`);
    ok(`locked: ${path} is 404 without fixtures`, l.status() === 404);
  }
  p = await page(b); await p.goto(`${BASE}/admin/customers`, { waitUntil: "networkidle" });
  await p.getByLabel("Search Customers").fill("fixture customer 3"); ok("admin: search filters", await p.locator("tbody tr").count() === 1);
  await p.getByLabel("Search Customers").fill(""); await p.getByRole("button", { name: "Next" }).click();
  ok("admin: pagination", /page 2 of 2/.test(await p.locator("main").innerText()));
  ok("locked: fixture recipient is unavailable in production", (await (await p.request.get(`${LOCKED}/g/fixturepub0001`)).text()).includes("data-gift-state"));

  // ---- APIs honest when unconfigured ----
  const cap = await (await p.request.get(`${BASE}/api/capabilities`)).json();
  ok("api: capabilities all false without credentials", Object.values(cap.capabilities ?? cap).every((v) => v === false || typeof v !== "boolean"));
  ok("api: capabilities never leak values", !/rzp_(test|live)_[A-Za-z0-9]+|eyJ[A-Za-z0-9]{10,}/.test(JSON.stringify(cap)));
  for (const [path, body] of [["/api/orders", { templateId: "royal-vows", amount: 1 }], ["/api/gifts/11111111-1111-4111-8111-111111111111/publish", {}], ["/api/gifts/11111111-1111-4111-8111-111111111111/unpublish", {}], ["/api/rsvp", { slug: "abcdefgh12345678", name: "Test Guest", attending: "yes", guests: 1 }], ["/api/account/delete", { confirm: "DELETE" }], ["/api/payments/verify", { razorpay_order_id: "o", razorpay_payment_id: "p", razorpay_signature: "s" }], ["/api/webhooks/razorpay", {}]]) {
    const r = await p.request.post(`${BASE}${path}`, { data: body, failOnStatusCode: false });
    ok(`api: ${path} refuses honestly (${r.status()})`, [400, 401, 503].includes(r.status()));
  }

  // ---- All 12 templates: load, no overflow at several widths, no errors ----
  for (const w of [320, 360, 390, 430, 768, 1024, 1440, 1920]) {
    p = await page(b, { viewport: { width: w, height: 900 } });
    let bad = [];
    for (const s of w <= 430 || w === 1440 ? SLUGS : SLUGS.slice(0, 3)) {
      await p.goto(`${BASE}/preview/${s}?embed=1`, { waitUntil: "load" }); await p.waitForTimeout(250);
      if ((await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) > 1) bad.push(s);
    }
    ok(`responsive ${w}px: no horizontal overflow`, bad.length === 0 && p.errs.length === 0, JSON.stringify(bad.concat(p.errs.slice(0, 2))));
    if (w === 390 || w === 1440) {
      await p.goto(BASE, { waitUntil: "networkidle" });
      ok(`responsive ${w}px: homepage no overflow`, (await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1);
    }
  }

  // ---- Studio, dashboard, account and checkout fit narrow screens ----
  for (const w of [320, 375, 430]) {
    p = await page(b, { viewport: { width: w, height: 800 } }); const bad = [];
    for (const path of ["/create/royal-vows", "/create/will-you-be-mine", "/gifts", "/account/sign-in", "/demo/checkout", "/contact", "/refunds"]) {
      await p.goto(`${BASE}${path}`, { waitUntil: "load" }); await p.waitForTimeout(500);
      if ((await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) > 1) bad.push(path);
    }
    ok(`responsive ${w}px: app screens have no horizontal overflow`, bad.length === 0, JSON.stringify(bad));
  }

  // ---- Reduced motion: templates still usable ----
  p = await page(b, { reducedMotion: "reduce" });
  await p.goto(`${BASE}/preview/birthday-wonderland?embed=1`, { waitUntil: "networkidle" }); await p.waitForTimeout(500);
  ok("reduced motion: opening control remains reachable", await p.locator("button").count() > 0 && p.errs.length === 0);

  // ---- Missing asset resilience ----
  p = await page(b); await p.route("**/assets/v3/**", (r) => r.abort());
  await p.goto(`${BASE}/preview/will-you-be-mine?embed=1`, { waitUntil: "load" }); await p.waitForTimeout(800);
  ok("assets: template survives missing character art", p.errs.length === 0 && (await p.locator("body").innerText()).length > 20);

  await b.close();
  console.log(fails ? `\n${fails} FAILED` : "\nall passed");
  process.exit(fails ? 1 : 0);
})();
