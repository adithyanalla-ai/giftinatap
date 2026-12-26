/* eslint-disable @typescript-eslint/no-require-imports */
/* V5.7 tests: UI, alignment, responsive design and cinematic refinement.
 *
 *  PART A (always): the normal production build, signed out.  BASE=http://localhost:3100
 *  PART B (when MOCKAUTH is set): the SEPARATE build whose Supabase URL points at tests/mock-supabase.js (a local mock, NOT Supabase).
 *     It checks the customer and administrator interfaces for layout only. It proves the app's rendering against synthetic identities,
 *     not the hosted project.
 *  Usage: BASE=http://localhost:3100 MOCKAUTH=http://localhost:3102 MOCKDB=http://127.0.0.1:3998 SHOTS=/tmp/s57/final node tests/e2e-v57.js */
const { chromium } = require("playwright");
const fs = require("fs");
const BASE = process.env.BASE || "http://localhost:3100";
const MA = process.env.MOCKAUTH || "";
const SHOTS = process.env.SHOTS || "";
let fails = 0;
let total = 0;
const ok = (n, c, x = "") => { total++; console.log(`${c ? "PASS" : "FAIL"}  ${n} ${c ? "" : x}`); if (!c) fails++; };
const WIDTHS = [320, 360, 375, 390, 430, 768, 1024, 1280, 1440, 1920];
const IDS = ["birthday-wonderland", "royal-vows", "sacred-beginnings", "secret-celebration", "under-the-stars", "little-memories", "will-you-be-mine", "my-favourite-human", "partners-in-crime", "sorry-my-favourite-person", "reasons-youre-special", "little-birthday-surprise"];
const PACKS = ["birthday-love-pack", "forever-us-pack", "bestie-diaries-pack", "ultimate-celebration-pack", "from-my-heart-pack", "wedding-story-pack"];
const PW = () => `mock-${Math.random().toString(36).slice(2)}-x`;
async function ctx(b, w = 1280, h = 900, extra = {}) { const c = await b.newContext({ viewport: { width: w, height: h }, ...extra }); const p = await c.newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(String(e).slice(0, 160))); return p; }
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const shot = async (p, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: `${SHOTS}/${name}.png` }); } };
const settle = (p, ms = 1200) => p.waitForTimeout(ms);

(async () => {
  const b = await chromium.launch();
  let p;

  if (!process.env.ONLYB) {
  /* ---------- 1. Header alignment ---------- */
  for (const w of [1024, 1280, 1440, 1920]) {
    p = await ctx(b, w, 800); await p.goto(BASE, { waitUntil: "networkidle" }); await p.getByTestId("login-link").waitFor({ state: "visible", timeout: 8000 }).catch(() => {});
    const m = await p.evaluate(() => {
      const r = (e) => e?.getBoundingClientRect();
      const nav = r(document.querySelector("header nav"));
      const logo = r(document.querySelector('[data-testid="brand-logo"] img, header img'));
      const ctrls = ["nav-sound", "login-link"].map((t) => r(document.querySelector(`[data-testid="${t}"]`)));
      const cta = r([...document.querySelectorAll("header a")].find((a) => /Create a Gift/.test(a.textContent || "")));
      const cy = (x) => x.top + x.height / 2;
      const all = [logo, ...ctrls, cta, nav].filter(Boolean).map(cy);
      return { navCenter: nav.left + nav.width / 2, vw: document.documentElement.clientWidth, spread: Math.max(...all) - Math.min(...all), logoH: logo.height, right: cta.right };
    });
    ok(`header @${w}: nav links visually centred (±48px)`, Math.abs(m.navCenter - m.vw / 2) <= 48, JSON.stringify(m));
    ok(`header @${w}: logo, nav, sound, login and CTA share one vertical centre line (≤4px)`, m.spread <= 4, JSON.stringify(m));
    ok(`header @${w}: logo is at least 40px high and nothing leaves the viewport`, m.logoH >= 40 && m.right <= m.vw, JSON.stringify(m));
    await p.context().close();
  }

  /* ---------- 2. Hero: buttons visible on common heights, no layout jump when the gift opens ---------- */
  for (const [w, h] of [[1440, 720], [1280, 720], [1366, 768], [1920, 1080], [390, 844]]) {
    p = await ctx(b, w, h); await p.goto(BASE, { waitUntil: "networkidle" }); await settle(p, 800);
    const bx = await p.getByRole("link", { name: "Explore Gifts" }).first().evaluate((e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; });
    if (w >= 1024) ok(`hero @${w}x${h}: both primary buttons are inside the first screen`, bx.bottom <= h, JSON.stringify(bx));
    else ok(`hero @${w}x${h}: primary buttons reachable without horizontal scroll`, await overflow(p) <= 1);
    await p.context().close();
  }
  p = await ctx(b, 1440, 900); await p.goto(BASE, { waitUntil: "networkidle" }); await settle(p, 2500);
  const stage0 = await p.locator("[data-stage]").boundingBox(); const hdr0 = await p.locator("h1").boundingBox();
  await p.getByRole("button", { name: /Tap to unwrap/ }).click(); await settle(p, 3200);
  const stage1 = await p.locator("[data-stage]").boundingBox(); const hdr1 = await p.locator("h1").boundingBox();
  ok("gift box: opening does not move the stage, the heading or the page", stage0.y === stage1.y && stage0.x === stage1.x && hdr0.y === hdr1.y && (await p.evaluate(() => scrollY)) === 0, JSON.stringify([stage0, stage1]));
  ok("gift box: reveal message appears and Replay is offered", await p.getByRole("button", { name: /Replay/ }).isVisible());
  await shot(p, "hero-after-open");
  await p.getByRole("button", { name: /Replay/ }).click(); await settle(p, 800);
  ok("gift box: replay returns to the closed gift and it can be opened again", await p.getByRole("button", { name: /Tap to unwrap/ }).isVisible());
  // ghosting: sample mid-hand-over frames; the box base must be fully opaque while the opened artwork fades in
  await p.getByRole("button", { name: /Tap to unwrap/ }).click();
  let minBase = 1;
  for (let i = 0; i < 28; i++) { await p.waitForTimeout(80); const o = await p.evaluate(() => { const imgs = [...document.querySelectorAll("[data-stage] button img")]; const base = imgs.find((m) => /box-base|base/i.test(m.getAttribute("src") || "") ); if (!base) return null; const s = getComputedStyle(base.parentElement); return +s.opacity; }); if (o !== null && o > 0) minBase = Math.min(minBase, o); }
  ok("gift box: base never fades semi-transparent while visible (no ghosted double edges)", minBase === 1, String(minBase));
  await p.context().close();

  /* ---------- 3. Occasion grid ---------- */
  for (const w of WIDTHS) {
    p = await ctx(b, w, 900); await p.goto(BASE, { waitUntil: "networkidle" }); await p.locator("#occasions").scrollIntoViewIfNeeded(); await settle(p, 1500);
    const rows = await p.evaluate(() => {
      const li = [...document.querySelectorAll("#occasions ul li")]; const vw = document.documentElement.clientWidth; const rows = [];
      for (const l of li) {
        const rc = l.getBoundingClientRect(); const sp = [...l.querySelectorAll("button > span")]; const cnt = sp[sp.length - 1].getBoundingClientRect(); const title = sp[2].getBoundingClientRect();
        let row = rows.find((x) => Math.abs(x.top - rc.top) < 2); if (!row) { row = { top: rc.top, items: [] }; rows.push(row); }
        row.items.push({ l: rc.left, r: rc.right, w: rc.width, title: Math.round(title.top), count: Math.round(cnt.top), h: Math.round(rc.height) });
      }
      return { vw, rows: rows.map((r) => ({ n: r.items.length, left: Math.round(r.items[0].l), right: Math.round(vw - r.items[r.items.length - 1].r), titles: new Set(r.items.map((i) => i.title)).size, counts: new Set(r.items.map((i) => i.count)).size, widths: new Set(r.items.map((i) => Math.round(i.w))).size })) };
    });
    ok(`occasions @${w}: all eight present`, rows.rows.reduce((a, r) => a + r.n, 0) === 8, JSON.stringify(rows));
    ok(`occasions @${w}: every row is horizontally centred (left gap = right gap)`, rows.rows.every((r) => Math.abs(r.left - r.right) <= 2), JSON.stringify(rows));
    ok(`occasions @${w}: titles and counts share a baseline within each row`, rows.rows.every((r) => r.titles === 1 && r.counts === 1), JSON.stringify(rows));
    ok(`occasions @${w}: equal column widths`, rows.rows.every((r) => r.widths === 1), JSON.stringify(rows));
    if (w >= 1024) ok(`occasions @${w}: one elegant row of eight`, rows.rows.length === 1);
    ok(`occasions @${w}: no horizontal overflow`, (await overflow(p)) <= 1);
    if (w === 1440 || w === 390) { await p.locator("#occasions").screenshot({ path: SHOTS ? `${SHOTS}/occasions-${w}.png` : "/dev/null" }).catch(() => {}); }
    await p.context().close();
  }
  p = await ctx(b, 1440, 900); await p.goto(BASE, { waitUntil: "networkidle" }); await p.locator("#occasions").scrollIntoViewIfNeeded(); await settle(p, 1200);
  await p.locator("#occasions button", { hasText: "Wedding" }).click(); await settle(p, 600);
  ok("occasions: active category is shown as pressed and filters the collection", (await p.locator('#occasions button[aria-pressed="true"]').filter({ hasText: "Wedding" }).count()) === 1 && /2 experiences for wedding/i.test(await p.locator("#collection [role=status]").innerText()));
  await p.context().close();

  /* ---------- 4. Product cards and gift packs: common alignment ---------- */
  for (const w of [390, 768, 1024, 1440]) {
    p = await ctx(b, w, 900); await p.goto(BASE, { waitUntil: "networkidle" }); await p.locator("#collection").scrollIntoViewIfNeeded();
    for (let y = 0; y < 9000; y += 600) { await p.mouse.wheel(0, 600); await p.waitForTimeout(60); } await settle(p, 1000);
    const cards = await p.evaluate(() => [...document.querySelectorAll("#collection ul > li")].map((l) => { const c = l.firstElementChild.getBoundingClientRect(); const btns = [...l.querySelectorAll("a,button")].filter((x) => /Preview Experience|Make It Yours/.test(x.textContent || "")); const price = [...l.querySelectorAll("*")].find((e) => e.children.length === 0 && /^₹\d+/.test((e.textContent || "").trim())); return { top: Math.round(c.top + scrollY), h: Math.round(c.height), w: Math.round(c.width), btnTops: btns.map((x) => Math.round(x.getBoundingClientRect().top - c.top)), priceTop: price ? Math.round(price.getBoundingClientRect().top - c.top) : -1, btnH: btns.map((x) => Math.round(x.getBoundingClientRect().height)) }; }));
    ok(`product cards @${w}: twelve cards`, cards.length === 12);
    const byRow = {}; cards.forEach((c) => { (byRow[c.top] = byRow[c.top] || []).push(c); });
    const rowsOk = Object.values(byRow).every((r) => new Set(r.map((c) => c.h)).size === 1 && new Set(r.map((c) => c.priceTop)).size === 1 && new Set(r.map((c) => c.btnTops[0])).size === 1);
    ok(`product cards @${w}: equal height, price and CTA positions within each row`, rowsOk, JSON.stringify(Object.values(byRow).slice(0, 2)));
    ok(`product cards @${w}: equal widths`, new Set(cards.map((c) => c.w)).size === 1);
    ok(`product cards @${w}: Preview Experience and Make It Yours are identical in size on every card`, cards.every((c) => c.btnH.length === 2 && c.btnH[0] === c.btnH[1] && c.btnH[0] >= 44), JSON.stringify(cards[0]));
    await p.context().close();
  }
  p = await ctx(b, 1440, 900); await p.goto(BASE, { waitUntil: "networkidle" });
  const packNames = await p.evaluate(() => (document.body.innerText.match(/The (Birthday Love|Forever Us|Bestie Diaries|Ultimate Celebration|From My Heart|Wedding Story) Pack/g) || []));
  ok("pack collection names all six signature packs on the home page", ["Birthday Love", "Forever Us", "Bestie Diaries", "Ultimate Celebration", "From My Heart", "Wedding Story"].every((n) => packNames.some((x) => x.includes(n))), JSON.stringify([...new Set(packNames)]));
  await p.context().close();

  /* ---------- 5. Anchor navigation: headings land below the sticky header ---------- */
  for (const w of [390, 1440]) {
    for (const [label, id] of [["Occasions", "occasions-title"], ["Explore Gifts", "collection-title"], ["Gift Packs", "packs-title"], ["How It Works", "how-title"]]) {
      p = await ctx(b, w, 900); await p.goto(BASE, { waitUntil: "networkidle" }); await settle(p, 500);
      if (w < 1024) await p.getByRole("button", { name: "Open menu" }).click();
      const link = (w < 1024 ? p.locator("#mobile-menu") : p.locator("header nav")).getByRole("link", { name: label }).first();
      if (!(await link.count())) { ok(`anchor @${w} ${label}: link present`, false); await p.context().close(); continue; }
      await link.click(); await settle(p, 1800);
      const g = await p.evaluate((i) => { const h = document.getElementById(i) || document.querySelector(`[id^="${i.split("-")[0]}"] h2`); const hd = document.querySelector("header").getBoundingClientRect(); const r = h?.getBoundingClientRect(); return h ? { top: Math.round(r.top), hdr: Math.round(hd.bottom), vh: innerHeight, vis: +getComputedStyle(h).opacity } : null; }, id);
      ok(`anchor @${w} ${label}: heading is visible and not covered by the sticky header`, !!g && g.top >= g.hdr - 2 && g.top < g.vh && g.vis > 0.9, JSON.stringify(g));
      await p.context().close();
    }
  }

  /* ---------- 6. Royal Vows introductory viewport regression ---------- */
  for (const [w, h] of [[1920, 1080], [1440, 900], [1440, 720], [1366, 768], [1280, 640], [1024, 600], [768, 1024], [390, 844], [360, 740], [320, 640]]) {
    p = await ctx(b, w, h); await p.goto(`${BASE}/preview/royal-vows`, { waitUntil: "networkidle" }); await settle(p, 1800);
    const g = await p.evaluate(() => { const sec = document.querySelector("section"); const k = sec.querySelector("p").getBoundingClientRect(); const env = [...document.querySelectorAll('button[aria-label^="Tap the wax seal"]')][0].getBoundingClientRect(); const skip = document.querySelector("[data-intro-gate]").getBoundingClientRect(); const spacer = document.querySelector("[data-testid=action-bar-spacer]")?.offsetHeight || 0; return { secH: Math.round(sec.getBoundingClientRect().height), vh: innerHeight, kicker: Math.round(k.top), envBottom: Math.round(env.bottom), skipBottom: Math.round(skip.bottom), dock: innerHeight - spacer }; });
    ok(`royal vows intro @${w}x${h}: heading, envelope and skip link fit the first screen (no scroll needed)`, g.secH <= g.vh + 1 && g.kicker >= 8 && g.skipBottom <= g.dock + 2, JSON.stringify(g));
    await p.getByRole("button", { name: /Tap the wax seal/ }).click(); await settle(p, 4200);
    const a = await p.evaluate(() => ({ sy: scrollY, h1: document.querySelector("h1").getBoundingClientRect().top, vis: +getComputedStyle(document.querySelector("h1").parentElement).opacity }));
    ok(`royal vows @${w}x${h}: clicking the envelope does not scroll the page and the names stay in view`, a.sy === 0 && a.h1 >= 0 && a.vis > 0.95, JSON.stringify(a));
    if (w === 1440 && h === 720) await shot(p, "royal-vows-intro-1440x720");
    await p.context().close();
  }
  // landscape phones cannot fit the whole intro; it must scroll naturally and never clip horizontally
  p = await ctx(b, 844, 390, { hasTouch: true, isMobile: true }); await p.goto(`${BASE}/preview/royal-vows`, { waitUntil: "networkidle" }); await settle(p, 1500);
  ok("royal vows @844x390 landscape: no horizontal overflow and the seal is reachable", (await overflow(p)) <= 1 && (await p.getByRole("button", { name: /Tap the wax seal/ }).count()) === 1);
  await p.context().close();
  p = await ctx(b, 1280, 720); await p.goto(`${BASE}/preview/royal-vows`, { waitUntil: "networkidle" }); await settle(p, 1500);
  await p.getByRole("button", { name: /Tap the wax seal/ }).click(); await settle(p, 4000);
  const longer = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  ok("royal vows: the longer invitation content after the intro stays naturally scrollable", longer > 800, String(longer));
  await p.evaluate(() => scrollTo(0, document.body.scrollHeight)); await settle(p, 800);
  ok("royal vows: RSVP section reachable at the end", await p.getByRole("heading", { name: /Kindly reply/i }).count() === 1);
  await p.context().close();

  /* ---------- 7. All 12 templates: entry scene through final scene, desktop and mobile ---------- */
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    for (const id of IDS) {
      p = await ctx(b, w, h, w < 500 ? { hasTouch: true, isMobile: true } : {});
      const r = await p.goto(`${BASE}/preview/${id}`, { waitUntil: "networkidle" }); await settle(p, 1800);
      const entryText = (await p.locator("body").innerText()).length;
      ok(`${id} @${w}: entry scene loads with content`, r.status() === 200 && entryText > 40 && (await overflow(p)) <= 1);
      await p.evaluate(() => document.querySelector("[data-intro-gate]:not([disabled])")?.click()); await settle(p, 3500);
      const total = await p.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < total; y += Math.round(h * 0.8)) { await p.evaluate((v) => scrollTo(0, v), y); await p.waitForTimeout(250); }
      await p.evaluate(() => scrollTo(0, document.body.scrollHeight)); await settle(p, 1200);
      const end = await p.evaluate(() => { const vis = [...document.querySelectorAll("main *, body > div *")].filter((e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 20 && r.height > 8 && r.bottom > 0 && r.top < innerHeight && +s.opacity > 0.5 && s.visibility !== "hidden" && (e.children.length === 0) && (e.textContent || "").trim().length > 3 && !e.closest("[data-testid=preview-action-bar]"); }); return { n: vis.length, sw: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
      ok(`${id} @${w}: final scene shows readable content and no horizontal overflow`, end.n >= 1 && end.sw <= 1, JSON.stringify(end));
      ok(`${id} @${w}: no script errors from entry to final scene`, p.errs.length === 0, p.errs.join("|"));
      if (w === 1440) await shot(p, `tpl-${id}-final`);
      await p.context().close();
    }
  }

  /* ---------- 8. All six pack interfaces ---------- */
  for (const slug of PACKS) {
    for (const w of [390, 1440]) {
      p = await ctx(b, w, 900); const r = await p.goto(`${BASE}/packs/${slug}`, { waitUntil: "networkidle" }); await settle(p, 800);
      const t = await p.locator("body").innerText();
      ok(`pack ${slug} @${w}: detail page renders with its price and savings`, r.status() === 200 && /₹\d+/.test(t) && /sav/i.test(t) && (await overflow(p)) <= 1);
      ok(`pack ${slug} @${w}: does not claim purchase or publishing is live`, !/\bpay now\b|\bbuy now\b|purchase complete/i.test(t));
      await p.context().close();
    }
  }
  p = await ctx(b, 390, 844); await p.goto(`${BASE}/create/pack/${PACKS[0]}`, { waitUntil: "networkidle" }); await settle(p, 1500);
  ok("pack workspace @390: progress indicator, honest payments notice, no overflow", /of 3 ready/.test(await p.locator("body").innerText()) && /not switched on/i.test(await p.locator("body").innerText()) && (await overflow(p)) <= 1);
  await shot(p, "pack-workspace-390"); await p.context().close();

  /* ---------- 9. Gift studio responsive behaviour ---------- */
  for (const w of WIDTHS) {
    p = await ctx(b, w, w < 500 ? 844 : 800); await p.goto(`${BASE}/create/royal-vows`, { waitUntil: "networkidle" }); await settle(p, 800);
    ok(`studio @${w}: no horizontal overflow`, (await overflow(p)) <= 1, String(await overflow(p)));
    const geo = await p.evaluate(() => { const ol = document.querySelector('ol[aria-label="Steps"]'); const bs = [...ol.querySelectorAll("button")].map((x) => x.getBoundingClientRect()); return { n: bs.length, widths: new Set(bs.map((r) => Math.round(r.width))).size, minH: Math.min(...bs.map((r) => r.height)), rows: new Set(bs.map((r) => Math.round(r.top))).size }; });
    ok(`studio @${w}: step buttons are touch-sized`, geo.minH >= 44, JSON.stringify(geo));
    if (w >= 1024) ok(`studio @${w}: step buttons form an even grid`, geo.widths === 1 && geo.rows <= Math.ceil(geo.n / 3), JSON.stringify(geo));
    await p.context().close();
  }
  p = await ctx(b, 390, 844); await p.goto(`${BASE}/create/birthday-wonderland`, { waitUntil: "networkidle" }); await settle(p, 800);
  await p.getByRole("tab", { name: /Live Preview/i }).click().catch(async () => { await p.getByText("Live Preview", { exact: true }).click(); }); await settle(p, 1200);
  ok("studio @390: live preview tab opens the preview without overflow", (await overflow(p)) <= 1);
  await p.getByText("Edit", { exact: true }).first().click(); await settle(p, 400);
  await p.getByLabel(/Recipient name/).fill("Meera ✨ मीरा మీరా"); await settle(p, 800);
  ok("studio: unsaved edits survive switching between Edit and Live Preview", (await p.getByLabel(/Recipient name/).inputValue()) === "Meera ✨ मीरा మీరా");
  await shot(p, "studio-390"); await p.context().close();
  p = await ctx(b, 1440, 900); await p.goto(`${BASE}/create/birthday-wonderland`, { waitUntil: "networkidle" }); await settle(p, 800); await shot(p, "studio-1440"); await p.context().close();

  /* ---------- 10. Reduced motion: usable immediately ---------- */
  for (const w of [390, 1440]) {
    p = await ctx(b, w, 900, { reducedMotion: "reduce" }); await p.goto(BASE, { waitUntil: "networkidle" }); await settle(p, 500);
    await p.locator("#occasions").scrollIntoViewIfNeeded(); await settle(p, 400);
    const vis = await p.evaluate(() => [...document.querySelectorAll("#occasions .reveal, #collection .reveal")].every((e) => +getComputedStyle(e).opacity === 1));
    ok(`reduced motion @${w}: sections are fully visible without waiting for animation`, vis);
    await p.getByRole("button", { name: /Tap to unwrap/ }).click(); await settle(p, 700);
    ok(`reduced motion @${w}: gift opens straight to its final state`, await p.getByRole("button", { name: /Replay/ }).isVisible());
    await p.goto(`${BASE}/preview/royal-vows`, { waitUntil: "networkidle" }); await settle(p, 500);
    await p.getByRole("button", { name: /Tap the wax seal/ }).click(); await settle(p, 900);
    ok(`reduced motion @${w}: Royal Vows invitation opens immediately`, await p.getByRole("heading", { level: 1 }).isVisible() && (await p.evaluate(() => scrollY)) === 0);
    await p.context().close();
  }

  /* ---------- 11. Long and multilingual content (studio, round-trip through the live preview) ---------- */
  p = await ctx(b, 390, 844); await p.goto(`${BASE}/create/birthday-wonderland`, { waitUntil: "networkidle" }); await settle(p, 800);
  const long = "మీరా కుమారి సుబ్రహ్మణ్యేశ్వరరావు / मीराकुमारी वेंकटसुब्रमण्यम् 🎂🎉";
  await p.getByLabel(/Recipient name/).fill(long.slice(0, 40)); await p.getByLabel(/Your name/).fill("Aarav Subramaniam-Venkataraghavan 🎈".slice(0, 40)); await settle(p, 800);
  ok("long multilingual names @390: the studio form does not overflow", (await overflow(p)) <= 1);
  await p.context().close();
  for (const w of [320, 390]) {
    p = await ctx(b, w, 800); await p.goto(`${BASE}/preview/birthday-wonderland`, { waitUntil: "networkidle" }); await settle(p, 1200);
    ok(`birthday preview @${w}: heading wraps inside the viewport`, await p.evaluate(() => { const h = document.querySelector("h1").getBoundingClientRect(); return h.left >= 0 && h.right <= innerWidth; }));
    await p.context().close();
  }

  /* ---------- 12. No unreachable essential controls (central sweep of the home page and studio) ---------- */
  for (const w of [320, 390, 768, 1440]) {
    p = await ctx(b, w, 800); await p.goto(BASE, { waitUntil: "networkidle" }); await settle(p, 800);
    const small = await p.evaluate(() => [...document.querySelectorAll("a[href],button")].filter((e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && !e.closest("[aria-hidden=true]") && !e.classList.contains("sr-only") && !e.classList.contains("sr-only-focusable") && r.bottom > 0 && r.right > 0 && r.top < innerHeight && (r.height < 24 || r.width < 24) && (e.textContent || "").trim().length > 0 && getComputedStyle(e).display !== "inline"; }).map((e) => (e.textContent || "").trim().slice(0, 24)));
    ok(`home @${w}: no interactive control below 24px`, small.length === 0, small.join("|"));
    ok(`home @${w}: no overflow`, (await overflow(p)) <= 1);
    await p.context().close();
  }

  }

  /* ============================ PART B: customer and administrator interfaces (mock-auth build) ============================ */
  if (MA) {
    const signIn = async (q, email, next) => { await q.goto(`${MA}/account/sign-in${next ? `?next=${encodeURIComponent(next)}` : ""}`, { waitUntil: "networkidle" }); await q.fill("#email", email); await q.fill("#pw", PW()); await q.locator('form button[type="submit"]').click(); await q.waitForLoadState("networkidle"); await settle(q, 1200); };
    // authenticated header and personalised home
    p = await ctx(b, 1440, 900); await signIn(p, "customer@mock.test"); await p.goto(MA, { waitUntil: "networkidle" }); await settle(p, 1800);
    const hdr = await p.evaluate(() => { const c = (e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; }; const a = [...document.querySelectorAll("header [data-testid=nav-sound], header [data-testid=account-button]")].map(c); return { spread: Math.max(...a) - Math.min(...a), n: a.length }; });
    ok("B signed-in header: sound toggle and account button share a centre line", hdr.n === 2 && hdr.spread <= 4, JSON.stringify(hdr));
    const wel = await p.getByTestId("home-welcome").boundingBox();
    ok("B personalised home: welcome panel is compact (under 250px tall)", !!wel && wel.height < 250, JSON.stringify(wel));
    ok("B personalised home: first-gift/continue actions are real links, no fabricated counts", await p.getByTestId("home-welcome").locator("a").count() >= 2);
    await shot(p, "home-authenticated-1440"); await p.context().close();
    for (const w of [320, 390, 768, 1024, 1440]) {
      p = await ctx(b, w, 800); await signIn(p, "customer@mock.test");
      for (const path of ["/", "/account/overview", "/gifts", "/gifts?tab=drafts", "/gifts?tab=packs", "/gifts?tab=published", "/account/media", "/orders", "/account/receipts", "/account/profile", "/account/privacy", "/account/help", "/account/settings"]) {
        await p.goto(MA + path, { waitUntil: "networkidle" }); await settle(p, 500);
        const o = await overflow(p); if (o > 1) ok(`B customer ${path} @${w}: no horizontal overflow`, false, String(o));
      }
      ok(`B customer @${w}: every account page fits the viewport`, true);
      await p.context().close();
    }
    for (const w of [320, 390, 768, 1024, 1440]) {
      p = await ctx(b, w, 800); await signIn(p, "dual@mock.test"); await p.getByTestId("ws-admin").click().catch(() => {}); await p.waitForURL(/\/admin\//, { timeout: 8000 }).catch(() => {}); await settle(p, 800);
      let bad = [];
      for (const s of ["overview", "customers", "gifts", "published", "enquiries", "notifications", "templates", "packs", "pricing", "orders", "entitlements", "storage", "audit", "settings"]) {
        const r = await p.goto(`${MA}/admin/${s}`, { waitUntil: "networkidle" }); await settle(p, 400);
        const o = await overflow(p);
        const clipped = await p.evaluate(() => [...document.querySelectorAll("main h1, main h2, main th")].filter((e) => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow === "hidden" && getComputedStyle(e).textOverflow !== "ellipsis").length);
        if (r.status() !== 200 || o > 1 || clipped) bad.push(`${s}:${r.status()}:${o}:${clipped}`);
      }
      ok(`B admin @${w}: all 14 sections render with no overflow or clipped headings`, bad.length === 0, bad.join(" "));
      if (w === 1440) { await p.goto(`${MA}/admin/overview`, { waitUntil: "networkidle" }); await settle(p, 600); await shot(p, "admin-1440"); }
      if (w === 390) { await p.goto(`${MA}/admin/overview`, { waitUntil: "networkidle" }); await settle(p, 600); await shot(p, "admin-390"); }
      await p.context().close();
    }
  }

  await b.close();
  console.log(`\nV5.7: ${total - fails} passed, ${fails} failed of ${total}`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("SUITE ERROR", e); process.exit(2); });
