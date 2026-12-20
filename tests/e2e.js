/* eslint-disable @typescript-eslint/no-require-imports */
/* Interaction regression tests (Playwright). Usage:
 *   npm run build && npx next start -p 3100 &   then   BASE=http://localhost:3100 npm run test:e2e
 * Requires `playwright` resolvable (global install: NODE_PATH=$(npm root -g)). */
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3100";
let fails = 0;
const ok = (name, cond, extra = "") => { console.log(`${cond ? "PASS" : "FAIL"}  ${name} ${extra}`); if (!cond) fails++; };

async function page(b, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, ...opts });
  const p = await ctx.newPage();
  p.errs = [];
  p.on("pageerror", (e) => p.errs.push(e.message));
  p.on("console", (m) => m.type() === "error" && p.errs.push(m.text().slice(0, 120)));
  return p;
}
const visible = (p, text) => p.getByText(text, { exact: false }).first().isVisible();
const opacity = (p, text) => p.getByText(text, { exact: false }).first().evaluate((el) => { let o = 1; for (let n = el; n; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity); return o; });

(async () => {
  const b = await chromium.launch();

  // Wedding entrance: nothing personal before opening, content after, rapid taps safe.
  let p = await page(b);
  await p.goto(`${BASE}/preview/sacred-beginnings?embed=1`, { waitUntil: "networkidle" });
  ok("wedding: entrance copy shown", await visible(p, "You are warmly invited"));
  ok("wedding: couple names hidden before opening", (await opacity(p, "Ananya")) < 0.05);
  const tap = p.locator('button[aria-label^="Tap to enter"]');
  await tap.click(); await tap.click({ force: true, timeout: 500 }).catch(() => {});
  await p.waitForTimeout(3600);
  ok("wedding: phase revealed after open", (await p.locator("section[data-phase]").getAttribute("data-phase")) === "revealed");
  ok("wedding: couple names visible", (await opacity(p, "Ananya")) > 0.95);
  ok("wedding: message visible", (await opacity(p, "With the blessings")) > 0.95);
  ok("wedding: page scrolls to ceremonies", await p.getByText("Join us for every").first().count() > 0);
  await p.click('button:has-text("Replay entrance")');
  ok("wedding: replay returns to closed", (await p.locator("section[data-phase]").getAttribute("data-phase")) === "closed");
  ok("wedding: no console errors", p.errs.length === 0, JSON.stringify(p.errs));

  // Skip path
  p = await page(b);
  await p.goto(`${BASE}/preview/sacred-beginnings?embed=1`, { waitUntil: "networkidle" });
  await p.click('button:has-text("View invitation")'); await p.waitForTimeout(3200);
  ok("wedding: skip reveals invitation", (await opacity(p, "Ananya")) > 0.95);

  // Reduced motion: immediate reveal
  p = await page(b, { reducedMotion: "reduce" });
  await p.goto(`${BASE}/preview/sacred-beginnings?embed=1`, { waitUntil: "networkidle" });
  await p.click('button[aria-label^="Tap to enter"]'); await p.waitForTimeout(500);
  ok("wedding: reduced motion reveals quickly", (await opacity(p, "Ananya")) > 0.95);

  // Envelope (Royal Vows): letter emerges, details appear only after opening
  p = await page(b);
  await p.goto(`${BASE}/preview/royal-vows?embed=1`, { waitUntil: "networkidle" });
  const seal = p.locator('button[aria-label*="wax seal"]').first();
  ok("envelope: seal present", await seal.count() > 0);
  await seal.click(); await p.waitForTimeout(2600);
  ok("envelope: letter readable after opening", await visible(p, "invite you to celebrate"));
  ok("envelope: no console errors", p.errs.length === 0, JSON.stringify(p.errs));

  // Birthday: wish extinguishes candles
  p = await page(b);
  await p.goto(`${BASE}/preview/birthday-wonderland?embed=1`, { waitUntil: "networkidle" });
  await p.click('button:has-text("Skip the unwrapping")').catch(() => {});
  await p.getByRole("button", { name: "Make a Wish" }).scrollIntoViewIfNeeded();
  await p.getByRole("button", { name: "Make a Wish" }).click(); await p.waitForTimeout(800);
  ok("birthday: wish message appears", await visible(p, "Wish made"));


  // Royal Vows: names are not shown before the opening
  p = await page(b);
  await p.goto(`${BASE}/preview/royal-vows?embed=1`, { waitUntil: "networkidle" });
  ok("royal-vows: couple names hidden before opening", (await opacity(p, "Ira")) < 0.05);
  ok("royal-vows: awaiting copy shown", await visible(p, "awaits you"));
  // the letter must never hang below the envelope while it is still inside the pocket
  await p.locator('button[aria-label*="wax seal"]').first().click();
  await p.waitForTimeout(300);
  const hang = await p.evaluate(() => {
    const letter = [...document.querySelectorAll("div")].find((d) => d.textContent?.includes("invite you to celebrate") && getComputedStyle(d).backgroundColor === "rgb(255, 250, 242)");
    if (!letter) return -1;
    const clip = letter.parentElement;
    const r = letter.getBoundingClientRect(); const c = clip.getBoundingClientRect();
    const cp = getComputedStyle(clip).clipPath;
    return cp.includes("inset") ? 0 : 1 + (r.bottom > c.bottom ? 1 : 0);
  });
  ok("envelope: letter layer is clipped to the envelope", hang === 0, `(${hang})`);
  await p.waitForTimeout(2600);
  ok("royal-vows: names visible after opening", (await opacity(p, "Ira")) > 0.95);

  // Secret Celebration: details only after the reveal; accessible alternative works
  p = await page(b);
  await p.goto(`${BASE}/preview/secret-celebration?embed=1`, { waitUntil: "networkidle" });
  ok("secret: venue hidden before opening", !(await p.getByText("The secret is out").count()));
  await p.click('button[aria-label*="break the seal"]'); await p.waitForTimeout(1400);
  await p.click('button:has-text("Reveal without scratching")'); await p.waitForTimeout(1200);
  ok("secret: announcement after reveal", await visible(p, "The secret is out"));
  ok("secret: no console errors", p.errs.length === 0, JSON.stringify(p.errs));

  // Under the Stars: lanterns are sequential and messages persist
  p = await page(b);
  await p.goto(`${BASE}/preview/under-the-stars?embed=1`, { waitUntil: "networkidle" });
  await p.click('button:has-text("Begin")'); await p.waitForTimeout(500);
  ok("stars: lantern 2 locked until lantern 1 released", await p.locator('button[aria-label^="Lantern 2, available after"]').isDisabled());
  await p.locator('button[aria-label="Release lantern 1"]').click({ force: true }); await p.waitForTimeout(2200);
  ok("stars: first message persists", await visible(p, "favourite person"));
  ok("stars: lantern 2 now available", await p.locator('button[aria-label="Release lantern 2"]').isEnabled());
  ok("stars: no console errors", p.errs.length === 0, JSON.stringify(p.errs));

  // Our Little Memories: pages reveal inside the book, controls work
  p = await page(b);
  await p.goto(`${BASE}/preview/little-memories?embed=1`, { waitUntil: "networkidle" });
  await p.click('button[aria-label*="open the scrapbook"]'); await p.waitForTimeout(1500);
  ok("memories: page 1 of 4", await visible(p, "Page 1 of 4"));
  await p.click('button:has-text("Next")'); await p.waitForTimeout(900);
  ok("memories: next page turns", await visible(p, "Page 2 of 4"));
  ok("memories: no console errors", p.errs.length === 0, JSON.stringify(p.errs));

  // Birthday opening: heading appears after unwrap, only once, rapid taps safe
  p = await page(b);
  await p.goto(`${BASE}/preview/birthday-wonderland?embed=1`, { waitUntil: "networkidle" });
  ok("birthday: heading hidden before opening", (await opacity(p, "Happy")) < 0.05);
  const g = p.locator('button[aria-label^="Tap to open"]');
  await g.click(); await g.click({ force: true, timeout: 300 }).catch(() => {}); await p.waitForTimeout(3400);
  ok("birthday: heading visible after opening", (await opacity(p, "Happy")) > 0.95);

  // Quick Preview: modes, restart, close, focus return
  p = await page(b, { viewport: { width: 1440, height: 900 } });
  await p.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await p.locator("#collection").scrollIntoViewIfNeeded();
  await p.locator('button:has-text("Quick Preview")').first().click(); await p.waitForTimeout(1500);
  ok("quick preview: dialog open", await p.locator("dialog[open]").count() === 1);
  const mobBox = await p.locator("dialog iframe").boundingBox();
  await p.click('button:has-text("Desktop")'); await p.waitForTimeout(900);
  const deskBox = await p.locator("dialog iframe").boundingBox();
  ok("quick preview: desktop mode is wider than mobile", deskBox.width > mobBox.width * 1.8, `(${Math.round(mobBox.width)} -> ${Math.round(deskBox.width)})`);
  ok("quick preview: iframe fits viewport", deskBox.y + deskBox.height <= 900);
  await p.click('button:has-text("Restart")'); await p.waitForTimeout(500);
  await p.click('dialog button:has-text("Close")'); await p.waitForTimeout(500);
  ok("quick preview: closes", await p.locator("dialog[open]").count() === 0);
  ok("quick preview: no console errors", p.errs.length === 0, JSON.stringify(p.errs));

  // ---- V2.5 ----
  const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC", "base64");

  // Sacred Beginnings: schedule-generated ceremonies expand; illustrative art labelled; no invented directions link
  p = await page(b, { viewport: { width: 1440, height: 900 } });
  await p.goto(`${BASE}/preview/sacred-beginnings?embed=1`, { waitUntil: "networkidle" });
  await p.locator('button[aria-label^="Tap to enter"]').click(); await p.waitForTimeout(3600);
  ok("sacred: one card per scheduled ceremony", await p.locator("ol > li h3").count() === 4);
  const det = p.getByRole("button", { name: "Details" }).first();
  await det.scrollIntoViewIfNeeded();
  ok("sacred: details collapsed", (await det.getAttribute("aria-expanded")) === "false");
  await det.click(); await p.waitForTimeout(700);
  ok("sacred: details expand", (await det.getAttribute("aria-expanded")) === "true");
  ok("sacred: scenery marked illustrative", await p.getByText("Scenery shown is illustrative").count() > 0);
  ok("sacred: no directions link without a configured URL", await p.getByRole("link", { name: "View directions" }).count() === 0);
  await p.getByRole("button", { name: /Open photo/ }).first().scrollIntoViewIfNeeded();
  await p.getByRole("button", { name: /Open photo/ }).first().click(); await p.waitForTimeout(500);
  ok("sacred: lightbox opens", await p.locator("dialog[open]").count() === 1);
  await p.keyboard.press("ArrowRight"); await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  ok("sacred: lightbox closes with Esc", await p.locator("dialog[open]").count() === 0);
  ok("sacred: no console errors", p.errs.length === 0, JSON.stringify(p.errs));

  // Homepage Romantic Universe: panorama is the environment (no old rectangular image, no gradient bands), mobile not stretched
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    p = await page(b, { viewport: { width: w, height: h } });
    await p.goto(`${BASE}/`, { waitUntil: "networkidle" });
    const sec = p.locator("#romantic"); await sec.scrollIntoViewIfNeeded(); await p.waitForTimeout(800);
    const info = await sec.evaluate((el) => ({ pano: !!el.querySelector('img[src*="panorama-romantic"]'), old: !!el.querySelector('img[src*="world-romantic"]'), w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height }));
    ok(`romantic ${w}: panorama used, old rectangle removed`, info.pano && !info.old);
    ok(`romantic ${w}: section height is content-driven`, info.h < (w > 600 ? 900 : 1200), String(Math.round(info.h)));
    ok(`romantic ${w}: lantern message works`, await (async () => { await p.locator('button[aria-label^="Lantern 1"]').click({ force: true }); await p.waitForTimeout(300); return p.getByText("You make ordinary days").isVisible(); })());
    ok(`romantic ${w}: no console errors`, p.errs.length === 0, JSON.stringify(p.errs));
  }

  // Scrapbook: real photos, enlarge to full screen
  p = await page(b, { viewport: { width: 390, height: 844 } });
  await p.goto(`${BASE}/preview/little-memories?embed=1`, { waitUntil: "networkidle" });
  await p.click('button[aria-label*="open the scrapbook"]'); await p.waitForTimeout(1500);
  ok("memories: sample photos load (no empty frames)", await p.getByText("Your photo here").count() === 0);
  await p.getByRole("button", { name: /View photo full screen/ }).first().click({ force: true }); await p.waitForTimeout(500);
  ok("memories: full-screen viewer opens", await p.locator("dialog[open]").count() === 1);
  await p.keyboard.press("Escape");

  // Recipient view: sample art is never shown (empty galleries disappear)
  p = await page(b, { viewport: { width: 390, height: 844 } });
  await p.goto(`${BASE}/preview/little-memories?draft=1&embed=1`, { waitUntil: "networkidle" }); await p.waitForTimeout(800);
  await p.click('button[aria-label*="open the scrapbook"]'); await p.waitForTimeout(1500);
  ok("recipient: no sample photos without customer uploads", await p.locator('img[src*="/assets/v25/friends"]').count() === 0);

  // Studio: replace, caption, reorder, fit controls, hide gallery, draft survives reload
  p = await page(b, { viewport: { width: 1440, height: 900 } });
  await p.goto(`${BASE}/create/under-the-stars`, { waitUntil: "networkidle" }); await p.waitForTimeout(1200);
  await p.getByRole("button", { name: /Photographs/ }).first().click(); await p.waitForTimeout(400);
  ok("studio: sample art is labelled, not published", await p.getByText("Sample art, not published").count() === 5);
  await p.locator('input[type=file]').first().setInputFiles({ name: "me.png", mimeType: "image/png", buffer: PNG }); await p.waitForTimeout(900);
  ok("studio: customer photo replaces sample", await p.getByText("Your photo, stored on this device only").count() === 1);
  await p.locator("#cap-p1").fill("Edited caption");
  await p.getByLabel("Move photo 1 later").click();
  await p.locator("select").first().selectOption("contain");
  await p.locator("header").getByRole("button", { name: "Save draft" }).click(); await p.waitForTimeout(400);
  await p.reload({ waitUntil: "networkidle" }); await p.waitForTimeout(1200);
  await p.getByRole("button", { name: /Photographs/ }).first().click(); await p.waitForTimeout(400);
  ok("studio: reorder persisted", (await p.locator("input[id^=cap-]").nth(1).inputValue()) === "Edited caption");
  ok("studio: customer upload persisted", await p.getByText("Your photo, stored on this device only").count() === 1);
  await p.getByRole("button", { name: "Remove" }).nth(1).click(); await p.waitForTimeout(300);
  ok("studio: removing sample art leaves the slot empty", await p.getByText("Empty. This spot is hidden in the gift.").count() === 1);
  ok("studio: no console errors", p.errs.length === 0, JSON.stringify(p.errs));

  // ---- Scroll storytelling ----
  // Animated homepage cards: hover plays one real-capture film at a time; pause/stop works; mobile has a visible Play action
  p = await page(b, { viewport: { width: 1440, height: 900 } });
  await p.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await p.locator("#collection").scrollIntoViewIfNeeded(); await p.waitForTimeout(800);
  const cards = p.locator("#collection article");
  await cards.nth(0).hover(); await p.waitForTimeout(600);
  ok("cards: hover plays a preview", await p.locator('img[src$="-tap.webp"], img[src*="-film.webp"]').count() === 1);
  await cards.nth(1).hover(); await p.waitForTimeout(600);
  ok("cards: only one preview plays at a time", await p.locator('img[src$="-tap.webp"], img[src*="-film.webp"]').count() === 1);
  await p.getByRole("button", { name: /Stop of/ }).first().click({ force: true }); await p.waitForTimeout(300);
  ok("cards: stop ends the preview", await p.locator('img[src$="-tap.webp"], img[src*="-film.webp"]').count() === 0);
  ok("cards: no console errors (desktop)", p.errs.length === 0, JSON.stringify(p.errs));
  p = await page(b, { viewport: { width: 390, height: 844 }, hasTouch: true });
  await p.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await p.locator("#collection").scrollIntoViewIfNeeded(); await p.waitForTimeout(800);
  const playBtn = p.getByRole("button", { name: /Play preview/ }).first();
  ok("cards: mobile shows a Play preview action", await playBtn.count() === 1);
  await playBtn.scrollIntoViewIfNeeded(); await playBtn.tap({ force: true }); await p.waitForTimeout(500);
  ok("cards: mobile Play starts the preview", await p.locator('img[src$="-tap.webp"], img[src*="-film.webp"]').count() === 1);
  await p.getByRole("button", { name: /Stop of/ }).first().click({ force: true }); await p.waitForTimeout(300);
  ok("cards: mobile Stop ends it", await p.locator('img[src$="-tap.webp"], img[src*="-film.webp"]').count() === 0);

  // Scroll engine measures the iframe's own viewport (Quick Preview), not the parent page
  p = await page(b, { viewport: { width: 1440, height: 900 } });
  await p.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await p.locator("#collection").scrollIntoViewIfNeeded();
  await p.locator('button:has-text("Quick Preview")').nth(2).click(); await p.waitForTimeout(2000);
  const fr = p.frames().find((f) => f.url().includes("/preview/"));
  ok("quick preview: embedded sample loaded", !!fr);
  if (fr) {
    await fr.evaluate(() => [...document.querySelectorAll("button")].find((x) => /skip the envelope|tap to open|tap to enter|break the seal|begin|open the scrapbook/i.test((x.getAttribute("aria-label") || "") + x.textContent))?.click());
    await p.waitForTimeout(3800);
    const before = await fr.evaluate(() => [...document.querySelectorAll("*")].filter((e) => e.style && e.style.getPropertyValue("--r")).length);
    await fr.evaluate(() => window.scrollTo(0, 1400)); await p.waitForTimeout(500);
    const winY = await fr.evaluate(() => window.scrollY);
    ok("quick preview: iframe scrolls in its own context", winY > 0 && (await p.evaluate(() => window.scrollY)) < 3000, `${winY}`);
    ok("quick preview: scroll variables set inside the iframe", before >= 0 && await fr.evaluate(() => [...document.querySelectorAll("*")].some((e) => e.style && e.style.getPropertyValue("--r") !== "")));
  }

  // Reduced motion: scroll effects fall back to the finished state (text fully visible)
  p = await page(b, { viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  await p.goto(`${BASE}/preview/sacred-beginnings?embed=1`, { waitUntil: "networkidle" });
  await p.locator('button[aria-label^="Tap to enter"]').click(); await p.waitForTimeout(1500);
  await p.getByText("Join us for every").first().scrollIntoViewIfNeeded(); await p.waitForTimeout(400);
  ok("reduced motion: unveil text fully visible", (await p.locator(".unveil-word").first().evaluate((el) => getComputedStyle(el).opacity)) === "1");
  ok("reduced motion: no scroll variables written", await p.evaluate(() => ![...document.querySelectorAll("*")].some((e) => e.style && e.style.getPropertyValue("--r") !== "")));

  // Scroll reveal is reversible and never hides content permanently: below-the-fold ceremony art becomes visible when reached
  p = await page(b, { viewport: { width: 390, height: 844 } });
  await p.goto(`${BASE}/preview/sacred-beginnings?embed=1`, { waitUntil: "networkidle" });
  await p.locator('button[aria-label^="Tap to enter"]').click(); await p.waitForTimeout(3600);
  await p.evaluate(() => window.scrollTo(0, 99999)); await p.waitForTimeout(400); // fast fling to the bottom
  ok("fast scroll: RSVP reachable", await p.getByText("Will you join us?").isVisible());
  await p.getByText("Join us for every").first().scrollIntoViewIfNeeded(); await p.waitForTimeout(600);
  const art = p.locator('img[alt^="Illustrative"]').first();
  ok("scroll reveal: ceremony art visible after scrolling to it", await art.evaluate((el) => { const r = el.getBoundingClientRect(); return r.width > 100 && r.height > 60; }));

  // Little Memories (desktop): scrolling turns pages, buttons still work
  p = await page(b, { viewport: { width: 1440, height: 900 } });
  await p.goto(`${BASE}/preview/little-memories?embed=1`, { waitUntil: "networkidle" });
  await p.click('button[aria-label*="open the scrapbook"]'); await p.waitForTimeout(1500);
  await p.evaluate(() => window.scrollBy(0, 700)); await p.waitForTimeout(900);
  ok("memories: scrolling advances the page", !(await visible(p, "Page 1 of 4")));
  await p.click('button:has-text("Previous")'); await p.waitForTimeout(900);
  ok("memories: buttons still work during scroll sync", await visible(p, "Page 1 of 4") || await visible(p, "Page 2 of 4"));

  await b.close();
  console.log(fails ? `\n${fails} FAILED` : "\nall passed");
  process.exit(fails ? 1 : 0);
})();
