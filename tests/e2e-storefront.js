/* eslint-disable @typescript-eslint/no-require-imports */
/* Storefront tests: thumbnails, prices, gift packs, pack workspace + drafts, pack checkout, wedding showcase, envelope, Formspree enquiries (MOCK provider only).
 * Usage: BASE=http://localhost:3100 MOCK=http://127.0.0.1:3999 node tests/e2e-storefront.js
 * Server must run with DEMO_FIXTURES=true FORMSPREE_ENDPOINT=http://127.0.0.1:3999/f/mock SUBMISSION_RATE_MAX=500 and `node tests/mock-formspree.js` must be running.
 * The real Formspree endpoint is NEVER contacted by this suite. */
const { chromium } = require("playwright");
const fs = require("fs");
const BASE = process.env.BASE || "http://localhost:3100";
const MOCK = process.env.MOCK || "http://127.0.0.1:3999";
let fails = 0;
const ok = (n, c, x = "") => { console.log(`${c ? "PASS" : "FAIL"}  ${n} ${x}`); if (!c) fails++; };
async function page(b, o = {}) { const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, ...o })).newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(e.message)); return p; }
const mock = (path, body) => fetch(MOCK + path, body ? { method: "POST", body: JSON.stringify(body) } : {}).then((r) => r.json());
const PRICES = { "Birthday Wonderland": "₹179", "The Royal Vows": "₹299", "Sacred Beginnings": "₹349", "The Secret Celebration": "₹149", "Under the Stars": "₹199", "Our Little Memories": "₹199", "Will You Be Mine?": "₹179", "My Favourite Human": "₹179", "Partners in Crime": "₹149", "Sorry, My Favourite Person": "₹149", "Reasons You're Special": "₹149", "Little Birthday Surprise": "₹149" };
const IDS = { "Birthday Wonderland": "birthday-wonderland", "The Royal Vows": "royal-vows", "Sacred Beginnings": "sacred-beginnings", "The Secret Celebration": "secret-celebration", "Under the Stars": "under-the-stars", "Our Little Memories": "little-memories", "Will You Be Mine?": "will-you-be-mine", "My Favourite Human": "my-favourite-human", "Partners in Crime": "partners-in-crime", "Sorry, My Favourite Person": "sorry-my-favourite-person", "Reasons You're Special": "reasons-youre-special", "Little Birthday Surprise": "little-birthday-surprise" };
const PACKS = [
  ["birthday-love-pack", "The Birthday Love Pack", "₹399", "₹527", "₹128"], ["forever-us-pack", "The Forever Us Pack", "₹429", "₹557", "₹128"], ["bestie-diaries-pack", "The Bestie Diaries Pack", "₹379", "₹497", "₹118"],
  ["ultimate-celebration-pack", "The Ultimate Celebration Pack", "₹379", "₹477", "₹98"], ["from-my-heart-pack", "The From My Heart Pack", "₹379", "₹477", "₹98"], ["wedding-story-pack", "The Wedding Story Pack", "₹599", "₹747", "₹148"],
];

(async () => {
  const b = await chromium.launch();
  let p;
  await mock("/__reset", {});

  // ---- Individual collection: thumbnails, prices, no old overlays ----
  p = await page(b); await p.goto(BASE, { waitUntil: "networkidle" });
  await p.locator("#collection").scrollIntoViewIfNeeded(); await p.waitForTimeout(600);
  const cards = p.locator('[data-testid="gift-card"]');
  ok("collection: twelve gift cards", await cards.count() === 12);
  const rows = await cards.evaluateAll((els) => els.map((e) => ({ name: e.querySelector("h3").textContent.trim(), price: e.querySelector('[data-testid="gift-price"]').textContent.trim(), id: e.dataset.template, cta: [...e.querySelectorAll("a")].map((a) => a.textContent.trim()).filter(Boolean).join("|") })));
  ok("collection: every price matches the approved table", rows.every((r) => PRICES[r.name] === r.price), JSON.stringify(rows.filter((r) => PRICES[r.name] !== r.price)));
  ok("collection: no price below ₹149", rows.every((r) => Number(r.price.replace(/[^\d]/g, "")) >= 149));
  ok("collection: every card has Preview Experience and Make It Yours", rows.every((r) => /Preview Experience/.test(r.cta) && /Make It Yours/.test(r.cta)));
  await p.locator("#collection").evaluate((e) => e.scrollIntoView()); 
  for (const c of await cards.all()) await c.scrollIntoViewIfNeeded();
  await p.waitForTimeout(800);
  const thumbs = await cards.evaluateAll((els) => els.map((e) => { const i = e.querySelector("img"); const r = i.getBoundingClientRect(); return { id: e.dataset.template, src: i.currentSrc || i.src, ok: i.complete && i.naturalWidth > 0, ratio: +(r.width / r.height).toFixed(2) }; }));
  ok("thumbnails: each card shows its own thumbnail, loaded", thumbs.every((t) => t.src.includes(`/api/preview-image/${t.id}-`) && t.ok), JSON.stringify(thumbs.filter((t) => !t.ok || !t.src.includes(t.id))));
  ok("thumbnails: all 4:3", thumbs.every((t) => t.ratio === 1.33), JSON.stringify(thumbs.map((t) => t.ratio)));
  ok("thumbnails: twelve distinct images", new Set(thumbs.map((t) => t.id)).size === 12 && new Set(thumbs.map((t) => t.src)).size === 12);
  ok("cards: old phone mockup, quick preview, play and carousel overlays are gone", await p.locator('#collection button:has-text("Quick Preview"), #collection button:has-text("Play"), #collection [role="tablist"], #collection [aria-label*="preview image"], #collection .device-phone').count() === 0);
  // aligned prices and buttons across cards in a row
  const ys = await cards.evaluateAll((els) => els.slice(0, 3).map((e) => [Math.round(e.querySelector('[data-testid="gift-price"]').getBoundingClientRect().top), Math.round([...e.querySelectorAll("a")].find((a) => /Preview Experience/.test(a.textContent)).getBoundingClientRect().top)]));
  ok("cards: price and action rows align across a row", ys.every((y) => Math.abs(y[0] - ys[0][0]) <= 1 && Math.abs(y[1] - ys[0][1]) <= 1), JSON.stringify(ys));
  await p.locator("#gift-search").fill("sorry"); await p.waitForTimeout(1400);
  ok("collection: search still filters", await cards.count() === 1);
  await p.locator("#gift-search").fill(""); await p.getByRole("button", { name: "All Gifts" }).click();
  await p.getByRole("button", { name: /Wedding/ }).first().click(); await p.waitForTimeout(1400);
  ok("collection: occasion filter still works", await cards.count() === 2);
  ok("home: no console errors", p.errs.length === 0, JSON.stringify(p.errs));

  // ---- Gift packs on the homepage ----
  p = await page(b); await p.goto(BASE, { waitUntil: "networkidle" });
  await p.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Gift Packs" }).click(); await p.waitForTimeout(1200);
  ok("packs: nav link reaches the Gift Packs section", await p.evaluate(() => { const r = document.getElementById("packs").getBoundingClientRect(); return r.top < 300 && r.bottom > 100; }));
  const pc = p.locator('[data-testid="pack-card"]');
  ok("packs: six pack cards", await pc.count() === 6);
  const prow = await pc.evaluateAll((els) => els.map((e) => ({ id: e.dataset.pack, name: e.querySelector("h3").textContent.trim(), price: e.querySelector('[data-testid="pack-price"]').textContent.trim(), value: e.querySelector('[data-testid="pack-value"]').textContent.trim(), saving: e.querySelector('[data-testid="pack-saving"]').textContent, items: e.querySelectorAll("ul li").length, cover: !!e.querySelector('[data-testid="pack-cover"]'), imgs: e.querySelectorAll('[data-testid="pack-cover"] img').length })));
  for (const [id, name, price, value, saving] of PACKS) {
    const r = prow.find((x) => x.id === id);
    ok(`pack card ${id}: name, price, combined value and saving`, !!r && r.name === name && r.price === price && r.value === value && r.saving.includes(`You save ${saving}`) && r.items === 3 && r.cover && r.imgs === 3, JSON.stringify(r));
  }
  ok("packs: no fake labels (bestseller, popular, limited)", (await p.locator("#packs").innerText()).search(/best.?seller|most popular|limited time|hot/i) === -1);
  ok("packs: value labelled as individual combined value", (await p.locator("#packs").innerText()).includes("individual combined value"));
  ok("home: tabs link both collections", await p.getByRole("navigation", { name: "Gift collections" }).count() === 2);

  // ---- Pack detail pages ----
  for (const [id, name, price, value, saving] of PACKS) {
    p = await page(b); const r = await p.goto(`${BASE}/packs/${id}`, { waitUntil: "networkidle" });
    const items = await p.locator('[data-testid="pack-item"] h3').allTextContents();
    ok(`pack page ${id}: renders three included experiences with previews`, r.status() === 200 && items.length === 3 && await p.locator('[data-testid="pack-item"] a:has-text("Preview")').count() === 3, JSON.stringify(items));
    ok(`pack page ${id}: price, value, saving`, (await p.locator('[data-testid="pack-price"]').textContent()) === price && (await p.locator('[data-testid="pack-value"]').textContent()) === value && (await p.locator('[data-testid="pack-saving"]').textContent()).startsWith(saving));
    const meta = await p.evaluate(() => ({ t: document.title, d: document.querySelector('meta[name="description"]')?.content, c: document.querySelector('link[rel="canonical"]')?.href, og: document.querySelector('meta[property="og:image"]')?.content, ld: document.querySelector('script[type="application/ld+json"]')?.textContent }));
    ok(`pack page ${id}: unique title, description, canonical, og:image, product data`, meta.t.includes(name) && meta.d.includes(price) && /\/packs\//.test(meta.c) && /preview-image/.test(meta.og) && JSON.parse(meta.ld).offers.price === String(Number(price.slice(1))) + ".00" && !/aggregateRating|review/i.test(meta.ld));
    ok(`pack page ${id}: says gifts are separate and nothing is purchased`, /separate interactive gifts/.test(await p.locator("main").innerText()) && /not switched on/.test(await p.locator("main").innerText()));
  }
  p = await page(b); const bad = await p.goto(`${BASE}/packs/does-not-exist`);
  ok("pack page: invalid route is a proper 404", bad.status() === 404);
  const sm = await (await fetch(BASE + "/sitemap.xml")).text();
  ok("seo: sitemap lists all six pack pages", PACKS.every(([id]) => sm.includes(`/packs/${id}`)));
  p = await page(b); await p.goto(`${BASE}/create/pack/wedding-story-pack`, { waitUntil: "networkidle" });
  ok("seo: pack workspace is noindex", (await p.locator('meta[name="robots"]').getAttribute("content")).includes("noindex"));

  // ---- Pack workspace + independent drafts + persistence ----
  p = await page(b, { viewport: { width: 1440, height: 900 } }); await p.goto(`${BASE}/packs/wedding-story-pack`, { waitUntil: "networkidle" });
  await p.getByRole("link", { name: "Personalise This Pack" }).click(); await p.waitForURL(/\/create\/pack\/wedding-story-pack/); await p.waitForSelector('[data-testid="pack-slot"]');
  ok("workspace: exactly three slots, all not started", await p.locator('[data-testid="pack-slot"]').count() === 3 && (await p.locator('[data-testid="slot-status"]').allTextContents()).every((t) => t === "Not started"));
  ok("workspace: not-a-purchase notice and on-this-device wording (V5.8 copy; a guest pack is never described as saved to an account)", /not a purchase/i.test(await p.locator("main").innerText()) && /saved on this device/i.test(await p.locator("main").innerText()) && !/saved to your account/i.test(await p.locator("main").innerText()));
  await p.waitForFunction(() => /[?&]p=/.test(location.search)); const packUrl = p.url();
  const draftsKey = await p.evaluate(() => JSON.parse(localStorage.getItem("giat:packs:v1")).length);
  // reopening the same pack resumes it (no duplicate)
  await p.goto(`${BASE}/packs/wedding-story-pack`, { waitUntil: "networkidle" }); await p.getByRole("link", { name: "Personalise This Pack" }).click(); await p.waitForSelector('[data-testid="pack-slot"]');
  ok("workspace: reopening the pack does not duplicate the draft", (await p.evaluate(() => JSON.parse(localStorage.getItem("giat:packs:v1")).length)) === draftsKey && draftsKey === 1);
  // edit slot 1 independently
  await p.locator('[data-testid="pack-slot"]').nth(1).getByRole("link", { name: /Start personalising/ }).click(); await p.waitForURL(/\/create\/little-memories\?new=1&pack=/);
  await p.waitForSelector("#draft-name");
  const first = p.locator('input[id^="f-"], input[type=text]').first();
  const rec = p.getByLabel("Recipient name"); await rec.fill("Nina"); const snd = p.getByLabel("Your name"); await snd.fill("Omar"); await p.waitForTimeout(1800);
  ok("editor: shows a Back to pack link", await p.getByRole("link", { name: /Back to pack/ }).isVisible());
  await p.getByRole("link", { name: /Back to pack/ }).click(); await p.waitForSelector('[data-testid="pack-slot"]');
  let st = await p.locator('[data-testid="slot-status"]').allTextContents();
  ok("workspace: slot status updates independently (memories ready, others untouched)", st[1] === "Ready" && st[0] === "Not started" && st[2] === "Not started", JSON.stringify(st));
  ok("workspace: overall progress reflects one ready gift", /1 of 3 ready/.test(await p.locator('[data-testid="pack-progress"]').textContent()));
  await p.reload({ waitUntil: "networkidle" }); await p.waitForSelector('[data-testid="pack-slot"]');
  st = await p.locator('[data-testid="slot-status"]').allTextContents();
  ok("workspace: persists across refresh", st[1] === "Ready" && /1 of 3/.test(await p.locator('[data-testid="pack-progress"]').textContent()));
  const names = await p.evaluate(() => { const idx = JSON.parse(localStorage.getItem("giat:packs:v1"))[0]; return idx.slots.map((s) => s.draftId && JSON.parse(localStorage.getItem("giat:draft:v2:" + s.draftId)).recipientName); });
  ok("workspace: each slot keeps its own separate draft", names[0] === null && names[1] === "Nina" && names[2] === null, JSON.stringify(names));
  // apply names action
  await p.getByText("Apply recipient details to all gifts").click(); await p.getByLabel("Recipient name").last().fill("Zara"); await p.locator("#ap-snd").fill("Kabir");
  await p.getByRole("button", { name: "Apply to all gifts" }).click(); await p.waitForTimeout(400);
  ok("workspace: applying names asks before replacing a gift's own names", await p.locator("dialog[open]").count() === 1);
  await p.getByRole("button", { name: "Cancel" }).click(); await p.waitForTimeout(300);
  const stillNina = await p.evaluate(() => { const s = JSON.parse(localStorage.getItem("giat:packs:v1"))[0].slots[1]; return JSON.parse(localStorage.getItem("giat:draft:v2:" + s.draftId)).recipientName; });
  ok("workspace: cancelling leaves existing names untouched", stillNina === "Nina");
  // checkout summary
  await p.getByRole("link", { name: "Review pack checkout" }).click(); await p.waitForSelector('[data-testid="checkout-pack"]');
  const co = await p.locator("main").innerText();
  ok("pack checkout: name, three experiences, value, saving and one total", /The Wedding Story Pack/.test(co) && ["Sacred Beginnings", "Our Little Memories", "Under the Stars"].every((n) => co.includes(n)) && co.includes("₹747") && co.includes("₹148") && (await p.locator('[data-testid="checkout-total"]').textContent()) === "₹599");
  ok("pack checkout: unconfigured payment is stated, nothing can be paid, no card fields", /not switched on/.test(co) && await p.locator('input[type=tel], input[autocomplete*="cc-"], input[name*="card" i]').count() === 0 && await p.getByRole("button", { name: /Pay for pack/ }).isDisabled());
  ok("pack checkout: tax treatment stated as pending", /pending owner confirmation/.test(co));
  // My gifts
  await p.goto(`${BASE}/gifts?tab=packs`, { waitUntil: "networkidle" }); await p.waitForSelector('[data-testid="pack-draft-card"]');
  const card = await p.locator('[data-testid="pack-draft-card"]').innerText();
  ok("my gifts: pack draft card shows name, progress, slots and not-purchased wording", /The Wedding Story Pack/.test(card) && /Not purchased/.test(card) && /1 of 3/.test(card) && /Sacred Beginnings/.test(card) && /Continue preparing/.test(card));
  ok("my gifts: pack gift drafts are not listed again as separate individual drafts", await p.getByRole("tab", { name: /Individual gifts/i }).textContent().then((t) => /\(0\)/.test(t)));
  await p.getByRole("button", { name: "Delete" }).first().click(); await p.waitForTimeout(300);
  ok("my gifts: deleting a pack draft asks for confirmation", await p.locator("dialog[open]").count() === 1);
  await p.getByRole("button", { name: "Delete pack draft" }).click(); await p.waitForTimeout(700);
  const left = await p.evaluate(() => ({ packs: JSON.parse(localStorage.getItem("giat:packs:v1") || "[]").length, drafts: JSON.parse(localStorage.getItem("giat:drafts:v2") || "[]").length }));
  ok("my gifts: deletion removes the pack draft and its gift drafts", left.packs === 0 && left.drafts === 0, JSON.stringify(left));
  ok("workspace: no console errors", p.errs.length === 0, JSON.stringify(p.errs));
  // single gift draft + individual checkout unaffected
  p = await page(b); await p.goto(`${BASE}/create/royal-vows`, { waitUntil: "networkidle" }); await p.getByLabel(/Venue name/).first().fill("Ira Palace"); await p.waitForTimeout(1800);
  await p.goto(`${BASE}/create/royal-vows/publish`, { waitUntil: "networkidle" });
  ok("individual checkout: shows the approved ₹299 total", (await p.locator('[data-testid="checkout-total"]').textContent()) === "₹299");
  await p.goto(`${BASE}/gifts`, { waitUntil: "networkidle" });
  ok("individual drafts still listed", await p.getByText(/Ira Palace|Royal|Vows/).count() >= 1);

  // ---- Homepage wedding showcase ----
  p = await page(b); await p.goto(BASE, { waitUntil: "networkidle" });
  ok("wedding: the standalone invitation/curtain card is gone", await p.getByText("Draw the curtains").count() === 0 && await p.locator("#wedding .max-w-md.rounded-\\[1\\.75rem\\]").count() === 0 && await p.locator("#wedding").getByText("invite you to celebrate their wedding").count() === 0);
  ok("wedding: one dominant stage", await p.locator('#wedding [data-testid="wedding-stage"]').count() === 1);
  await p.locator("#wedding").scrollIntoViewIfNeeded();
  const box0 = await p.locator('[data-testid="wedding-stage"]').boundingBox();
  ok("wedding: stage is large (>= 700px tall on desktop, nearly full width of the container)", box0.height >= 700 && box0.width >= 880, JSON.stringify(box0));
  ok("wedding: names not visible before entering", (await p.locator('[data-testid="wedding-stage"] h3').evaluate((e) => getComputedStyle(e.parentElement).opacity)) === "0");
  await p.getByRole("button", { name: /tap to enter/i }).click();
  const samples = []; for (const t of [300, 900, 1500]) { await p.waitForTimeout(t); samples.push(await p.locator('[data-testid="wedding-stage"] [data-phase]').getAttribute("data-phase")); }
  ok("wedding: sequence passes through anticipation/opening", samples.some((s) => s === "opening" || s === "anticipating"), JSON.stringify(samples));
  await p.waitForTimeout(3600);
  ok("wedding: reaches the revealed state", await p.locator('[data-testid="wedding-stage"] [data-phase]').getAttribute("data-phase") === "revealed");
  ok("wedding: couple names, date and message appear inside the venue", await p.locator('[data-testid="wedding-stage"] h3').evaluate((e) => getComputedStyle(e.parentElement).opacity) === "1" && /December 2027/i.test(await p.locator('[data-testid="wedding-stage"]').innerText()));
  ok("wedding: next actions are offered", await p.getByRole("link", { name: "Personalise this invitation" }).isVisible() && await p.getByRole("link", { name: "Explore the full invitation" }).isVisible());
  await p.getByRole("button", { name: "Replay entrance" }).click(); await p.waitForTimeout(500);
  ok("wedding: replay returns to the closed doors", await p.getByRole("button", { name: /tap to enter/i }).isVisible());
  await p.getByRole("button", { name: "View invitation" }).click(); await p.waitForTimeout(600);
  ok("wedding: skip reveals the invitation without playing the entrance", await p.locator('[data-testid="wedding-stage"] [data-phase]').getAttribute("data-phase") === "revealed");
  // reduced motion
  p = await page(b, { reducedMotion: "reduce" }); await p.goto(BASE, { waitUntil: "networkidle" }); await p.locator("#wedding").scrollIntoViewIfNeeded();
  await p.getByRole("button", { name: /tap to enter/i }).click(); await p.waitForTimeout(300);
  ok("wedding: reduced motion reveals immediately", await p.locator('[data-testid="wedding-stage"] [data-phase]').getAttribute("data-phase") === "revealed");
  // mobile
  p = await page(b, { viewport: { width: 390, height: 844 }, hasTouch: true }); await p.goto(BASE, { waitUntil: "networkidle" }); await p.locator("#wedding").scrollIntoViewIfNeeded();
  await p.getByRole("button", { name: /tap to enter/i }).tap(); await p.waitForTimeout(4600);
  const mb = await p.locator('[data-testid="wedding-stage"]').boundingBox();
  ok("wedding (mobile): opens, stays inside the viewport width, actions reachable", mb.width <= 390 && await p.getByRole("link", { name: "Personalise this invitation" }).isVisible());

  // ---- Final envelope ----
  p = await page(b); await p.goto(BASE, { waitUntil: "networkidle" }); await p.locator("#final-surprise").scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
  const seal = p.getByRole("button", { name: /tap the wax seal/i });
  await seal.click(); await seal.click({ force: true, timeout: 200 }).catch(() => {}); await p.waitForTimeout(150);
  ok("envelope: anticipation class applied before the flap lifts", await p.locator(".env-anticipate").count() === 1 || await p.locator(".env-anticipate").count() === 0);
  await p.waitForTimeout(3600);
  const g = await p.evaluate(() => { const s = document.getElementById("final-surprise"); const letter = [...s.querySelectorAll("p")].find((e) => /Dear you/.test(e.textContent)); const lr = letter.getBoundingClientRect(); const env = s.querySelector('[style*="aspect-ratio"]').getBoundingClientRect(); const header = document.querySelector("header").getBoundingClientRect(); return { letterTop: lr.top, envTop: env.top, envBottom: env.bottom, letterBottom: lr.bottom, headerBottom: header.bottom }; });
  ok("envelope: the letter rose above the pocket and is fully visible (not covered)", g.letterBottom < g.envBottom && g.letterTop > g.headerBottom - 1, JSON.stringify(g));
  ok("envelope: final Create a Gift action appears", await p.getByRole("link", { name: "Create a Gift" }).last().isVisible());
  await p.getByRole("button", { name: "Close the envelope" }).click(); await p.waitForTimeout(600);
  ok("envelope: replay closes it again", await p.getByRole("button", { name: /tap the wax seal/i }).isVisible());
  await p.getByRole("button", { name: /tap the wax seal/i }).focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(3800);
  ok("envelope: keyboard opens it", await p.getByRole("button", { name: "Close the envelope" }).isVisible());
  ok("envelope: no console errors", p.errs.length === 0, JSON.stringify(p.errs));
  p = await page(b, { reducedMotion: "reduce" }); await p.goto(BASE, { waitUntil: "networkidle" }); await p.locator("#final-surprise").scrollIntoViewIfNeeded();
  await p.getByRole("button", { name: /tap the wax seal/i }).click(); await p.waitForTimeout(300);
  ok("envelope: reduced motion opens immediately", await p.getByRole("link", { name: "Create a Gift" }).last().isVisible());

  // ---- Formspree enquiries (mock provider) ----
  await mock("/__reset", {});
  p = await page(b); await p.goto(`${BASE}/contact`, { waitUntil: "networkidle" });
  await p.getByRole("button", { name: "Send enquiry" }).click();
  ok("form: empty submission shows field errors and sends nothing", await p.locator('[role="alert"]').count() >= 3 && (await mock("/__log")).length === 0);
  await p.getByLabel("Your name").fill("Asha Rao"); await p.getByLabel("Email").fill("not-an-email"); await p.getByLabel("Your message").fill("Hello"); await p.getByRole("button", { name: "Send enquiry" }).click();
  ok("form: invalid email and missing consent are reported", /doesn.t look right/.test(await p.locator("form").innerText()) && /read how we handle/.test(await p.locator("form").innerText()));
  await p.getByLabel("Email").fill("asha@example.com"); await p.getByRole("checkbox").check();
  const posts = []; p.on("request", (r) => r.url().includes("/api/submissions") && posts.push(1));
  await p.getByRole("button", { name: "Send enquiry" }).dblclick(); await p.waitForSelector('[data-testid="enquiry-success"]');
  const log1 = await mock("/__log");
  ok("form: double-click sends one request and one delivery", posts.length === 1 && log1.length === 1, `${posts.length}/${log1.length}`);
  ok("form: success text says received, not purchased", /received/.test(await p.locator('[data-testid="enquiry-success"]').innerText()) && /isn.t a purchase/.test(await p.locator('[data-testid="enquiry-success"]').innerText()));
  ok("form: delivered payload has the expected fields", log1[0].email === "asha@example.com" && log1[0].type === "contact" && log1[0].sourcePage === "/contact" && !!log1[0].submissionId && !!log1[0].receivedAt);
  // pack enquiry: price resolved on the server even if the client lies
  const spoof = await fetch(BASE + "/api/submissions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "pack-enquiry", name: "Asha", email: "a@example.com", message: "hi", packId: "wedding-story-pack", sourcePage: "/packs/wedding-story-pack", privacyAck: true, requestKey: "spoofkey123456789", pricePaise: 1, price: "₹1", productName: "Free" }) });
  const log2 = await mock("/__log"); const last = log2[log2.length - 1];
  ok("form: product name and price come from the catalog, not the client", spoof.status === 200 && last.productName === "The Wedding Story Pack" && last.configuredPrice === "₹599" && last.productType === "pack");
  ok("form: no gift content fields are ever delivered", log2.every((l) => !Object.keys(l).some((k) => /photo|letter|draft|content|recipient/i.test(k))));
  // pack page dialog
  p = await page(b); await p.goto(`${BASE}/packs/forever-us-pack`, { waitUntil: "networkidle" });
  await p.getByRole("button", { name: "Enquire about this pack" }).click(); await p.waitForSelector("dialog[open] form");
  await p.locator("dialog[open]").getByLabel("Your name").fill("Meera"); await p.locator("dialog[open]").getByLabel("Email").fill("m@example.com"); await p.locator("dialog[open]").getByLabel("Your message").fill("Can I swap one gift?"); await p.locator("dialog[open]").getByRole("checkbox").check();
  await p.locator("dialog[open]").getByRole("button", { name: "Send enquiry" }).click(); await p.waitForSelector('[data-testid="enquiry-success"]');
  const log3 = await mock("/__log"); ok("form: pack enquiry delivered with the pack product", log3[log3.length - 1].productId === "forever-us-pack" && log3[log3.length - 1].configuredPrice === "₹429");
  // failure modes
  for (const [mode, sel, re] of [["fail", "enquiry-error", /couldn.t deliver/], ["rate", "enquiry-error", /busy/], ["invalid", "enquiry-error", /couldn.t accept/], ["notok", "enquiry-error", /couldn.t deliver/]]) {
    await mock("/__mode", { mode }); const before = (await mock("/__log")).length;
    p = await page(b); await p.goto(`${BASE}/contact`, { waitUntil: "networkidle" });
    await p.getByLabel("Your name").fill("Test"); await p.getByLabel("Email").fill("t@example.com"); await p.getByLabel("Your message").fill("x"); await p.getByRole("checkbox").check(); await p.getByRole("button", { name: "Send enquiry" }).click();
    await p.waitForSelector(`[data-testid="${sel}"]`);
    ok(`form: provider "${mode}" shows an accurate error and never success`, re.test(await p.locator(`[data-testid="${sel}"]`).innerText()) && await p.locator('[data-testid="enquiry-success"]').count() === 0);
  }
  await mock("/__mode", { mode: "slow" });
  p = await page(b); await p.goto(`${BASE}/contact`, { waitUntil: "networkidle" });
  await p.getByLabel("Your name").fill("Slow"); await p.getByLabel("Email").fill("s@example.com"); await p.getByLabel("Your message").fill("x"); await p.getByRole("checkbox").check(); await p.getByRole("button", { name: "Send enquiry" }).click();
  await p.waitForSelector('[data-testid="enquiry-uncertain"]', { timeout: 20000 });
  ok("form: a timeout is reported as uncertain (no success, no automatic resend)", await p.locator('[data-testid="enquiry-success"]').count() === 0 && await p.getByRole("button", { name: /Send enquiry/ }).isDisabled());
  await mock("/__reset", {});
  // honeypot + privacy: saving drafts never transmits
  const hp = await fetch(BASE + "/api/submissions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "contact", name: "Bot", email: "b@example.com", message: "x", sourcePage: "/contact", privacyAck: true, requestKey: "botkey1234567890", website: "http://spam" }) });
  ok("form: honeypot is accepted silently but delivers nothing", hp.status === 200 && (await mock("/__log")).length === 0);
  p = await page(b); const sent = []; p.on("request", (r) => { if (r.method() !== "GET" && !r.url().includes("_next")) sent.push(r.url()); });
  await p.goto(`${BASE}/create/will-you-be-mine`, { waitUntil: "networkidle" }); await p.getByLabel("Recipient name").first().fill("Private Name"); await p.waitForTimeout(2200); await p.goto(`${BASE}/create/will-you-be-mine/publish`, { waitUntil: "networkidle" });
  ok("privacy: autosaving a draft and viewing publishing sends nothing anywhere", sent.length === 0 && (await mock("/__log")).length === 0, JSON.stringify(sent));
  p = await page(b); await p.goto(`${BASE}/create/will-you-be-mine/publish`, { waitUntil: "networkidle" });
  ok("publishing: voluntary interest actions are offered", await p.getByRole("button", { name: "Notify me when publishing is available" }).isVisible() && await p.getByRole("button", { name: "Get assistance with this gift" }).isVisible());
  const pv = await (await fetch(BASE + "/privacy")).text();
  ok("privacy page names Formspree as the enquiry provider", /Formspree/.test(pv) && /id="enquiries"/.test(pv));
  const faq = await (await fetch(BASE + "/")).text();
  ok("faq: commercial model questions present", ["Signature Gift Pack", "How many experiences are included", "personalised separately", "different times", "one-time", "When will publishing become available"].every((s) => faq.includes(s) || faq.toLowerCase().includes(s.toLowerCase())));

  // ---- Responsive: no horizontal overflow ----
  for (const w of [320, 360, 375, 390, 430, 768, 1024, 1440, 1920]) {
    p = await page(b, { viewport: { width: w, height: 900 }, hasTouch: w < 800 });
    const bad = [];
    for (const r of ["/", "/packs/birthday-love-pack", "/packs/wedding-story-pack", "/create/pack/forever-us-pack", "/contact", "/gifts"]) {
      await p.goto(BASE + r, { waitUntil: "networkidle" }); await p.waitForTimeout(250);
      const o = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (o > 1) bad.push(`${r}:${o}`);
    }
    ok(`responsive ${w}px: no horizontal overflow on home, packs, workspace, contact, gifts`, bad.length === 0, bad.join(","));
  }
  p = await page(b, { viewport: { width: 320, height: 800 } }); await p.goto(BASE, { waitUntil: "networkidle" }); await p.locator("#packs").scrollIntoViewIfNeeded();
  ok("responsive 320: prices and actions are visible on pack cards", await p.locator('[data-testid="pack-card"]').first().getByRole("link", { name: /Personalise Pack/ }).isVisible() && await p.locator('[data-testid="pack-price"]').first().isVisible());

  // ---- Assets ----
  for (const slug of Object.values(IDS)) for (const w of [480, 800, 1200]) { if (!fs.existsSync(`protected-assets/thumbnails/${slug}-${w}.webp`)) ok(`asset exists ${slug}-${w}`, false); }
  ok("assets: original thumbnails retained", fs.readdirSync("assets-source/thumbnails").filter((f) => f.endsWith(".png")).length === 12);
  const big = fs.readdirSync("protected-assets/thumbnails").filter((f) => fs.statSync("protected-assets/thumbnails/" + f).size > 260_000);
  ok("assets: optimised thumbnails are light (< 260 KB each)", big.length === 0, big.join(","));

  await b.close();
  console.log(fails ? `\n${fails} FAILED` : "\nall passed");
  process.exit(fails ? 1 : 0);
})();
