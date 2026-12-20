/* eslint-disable @typescript-eslint/no-require-imports */
/* Character-world templates (v3): interaction, layout, motion, resilience and cleanup tests.
 * Usage: BASE=http://localhost:3100 node tests/e2e-v3.js   (needs a production server and global Playwright) */
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3100";
let fails = 0;
const ok = (name, cond, extra = "") => { console.log(`${cond ? "PASS" : "FAIL"}  ${name} ${extra}`); if (!cond) fails++; };
const SLUGS = ["will-you-be-mine", "my-favourite-human", "partners-in-crime", "sorry-my-favourite-person", "reasons-youre-special", "little-birthday-surprise"];
const GATE = { "will-you-be-mine": 'button[aria-label^="Tap to open the letter"]', "reasons-youre-special": 'button[aria-label="Tap to open the gift"]' };

async function page(b, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, ...opts });
  const p = await ctx.newPage();
  p.errs = [];
  p.on("pageerror", (e) => p.errs.push(e.message));
  p.on("console", (m) => m.type() === "error" && p.errs.push(m.text().slice(0, 140)));
  return p;
}
const open = async (p, slug, q = "?embed=1") => {
  await p.goto(`${BASE}/preview/${slug}${q}`, { waitUntil: "networkidle" });
  if (GATE[slug]) { await p.locator(GATE[slug]).click({ force: true }); await p.waitForTimeout(500); }
};

(async () => {
  const b = await chromium.launch();
  let p;

  // ---- Homepage collection ----
  p = await page(b, { viewport: { width: 1440, height: 900 } });
  await p.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await p.locator("#collection").scrollIntoViewIfNeeded(); await p.waitForTimeout(600);
  ok("home: twelve templates listed", await p.locator("#collection article").count() === 12);
  ok("home: every card has Preview Experience + Make It Yours", await p.getByRole("link", { name: /^Preview Experience/ }).count() === 12 && await p.getByRole("link", { name: /^Make It Yours/ }).count() === 12);
  const chip = (n) => p.locator("#occasions button", { hasText: new RegExp(`^\\s*${n}\\s*`) }).first();
  const names_ = () => p.locator("#collection article h3").allTextContents();
  const settle = async (n) => { for (let i = 0; i < 30; i++) { if ((await p.locator("#collection article").count()) === n) return; await p.waitForTimeout(100); } };
  for (const [label, expect] of [["Proposals", ["Will You Be Mine?"]], ["Apology", ["Sorry, My Favourite Person"]]]) {
    await chip(label).scrollIntoViewIfNeeded(); await chip(label).click(); await settle(1);
    const names = await names_();
    ok(`home: ${label} filter shows only relevant gifts`, JSON.stringify(names) === JSON.stringify(expect), JSON.stringify(names));
  }
  await chip("Memories").click(); await p.waitForTimeout(1000);
  ok("home: Memories filter shows several gifts", await p.locator("#collection article").count() >= 3);
  await p.getByRole("button", { name: "All Gifts" }).click(); await settle(12);
  await p.locator("#gift-search").fill("sorry"); await settle(1);
  ok("home: search finds the apology template", await p.locator("#collection article h3").allTextContents().then((a) => a.length === 1 && /Sorry/.test(a[0])));
  ok("home: no console errors", p.errs.length === 0, JSON.stringify(p.errs));

  // Quick Preview of a new template: real renderer, restart, close keeps scroll position
  await p.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await p.locator("#collection").scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
  await p.evaluate(() => window.scrollBy(0, 300)); await p.waitForTimeout(300);
  const y0 = await p.evaluate(() => Math.round(window.scrollY));
  await p.getByRole("button", { name: /Quick Preview of Will You Be Mine/ }).click({ force: true }); await p.waitForTimeout(900);
  const fr = p.frameLocator('iframe[title$="live sample"]');
  ok("quick preview: renders the real template", await fr.locator("text=psst").first().isVisible());
  ok("quick preview: offers Open Full Experience and Make It Yours", await p.getByRole("link", { name: "Open Full Experience" }).isVisible() && await p.getByRole("link", { name: "Make It Yours" }).last().isVisible());
  await fr.locator('button[aria-label^="Tap to open the letter"]').click({ force: true }); await p.waitForTimeout(500);
  await p.getByRole("button", { name: "Restart" }).click(); await p.waitForTimeout(900);
  ok("quick preview: restart returns to the sealed letter", await fr.locator('button[aria-label^="Tap to open the letter"]').isVisible());
  await p.getByRole("button", { name: "Close", exact: true }).click(); await p.waitForTimeout(700);
  const y1 = await p.evaluate(() => Math.round(window.scrollY));
  ok("quick preview: closing keeps the homepage scroll position", Math.abs(y1 - y0) < 4, `${y0} -> ${y1}`);

  // ---- Will You Be Mine ----
  p = await page(b);
  await p.goto(`${BASE}/preview/will-you-be-mine?embed=1`, { waitUntil: "networkidle" });
  ok("mine: sealed letter first, question not yet in the page", await p.getByRole("heading", { name: "Will you be mine?" }).count() === 0);
  const posts = []; p.on("request", (r) => r.method() !== "GET" && posts.push(r.url()));
  await p.locator(GATE["will-you-be-mine"]).click({ force: true }); await p.waitForTimeout(600);
  ok("mine: bouquet, polaroids and kiss scenes appear after opening", await p.getByText("Flowers, because words weren't enough").count() > 0 && await p.getByRole("button", { name: /Open photo/ }).count() === 4);
  const yes = p.getByRole("button", { name: "Yes", exact: true }), notYet = p.getByRole("button", { name: "Not yet" });
  await yes.scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
  const box0 = await notYet.boundingBox();
  await p.mouse.move(box0.x + box0.width / 2, box0.y + box0.height / 2); await p.mouse.move(box0.x + 5, box0.y + 5); await p.waitForTimeout(300);
  const box1 = await notYet.boundingBox();
  ok("mine: Not yet never moves away from the pointer", Math.abs(box0.x - box1.x) < 1 && Math.abs(box0.y - box1.y) < 1);
  await notYet.focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(500);
  ok("mine: Not yet gets a kind reply", await p.getByText("That's okay.").isVisible() && await p.getByText("there is no hurry").isVisible());
  await p.getByRole("button", { name: "Go back to the question" }).click(); await p.waitForTimeout(300);
  await p.getByRole("button", { name: "Yes", exact: true }).focus(); await p.keyboard.press("Space"); await p.waitForTimeout(500);
  ok("mine: Yes celebrates", await p.getByText("You said yes!").isVisible());
  ok("mine: closing letter after the answer", await p.getByText("thank you for reading this far").first().count() > 0);
  ok("mine: nothing is submitted anywhere", posts.length === 0, JSON.stringify(posts));
  ok("mine: no console errors", p.errs.length === 0, JSON.stringify(p.errs));

  // ---- Hearts (reasons), gallery, jokes, gifts, candle, sorry ----
  p = await page(b);
  await open(p, "my-favourite-human");
  const hearts = p.getByRole("button", { name: /^Reveal reason \d+ of 6$/ });
  ok("human: six hearts from six reasons", await hearts.count() === 6);
  await hearts.first().scrollIntoViewIfNeeded(); await hearts.first().click();
  ok("human: progress updates and message shows", await p.getByText("1 of 6 reasons found").isVisible() && await p.getByRole("progressbar").getAttribute("aria-valuenow") === "1");
  for (let i = 0; i < 5; i++) await p.getByRole("button", { name: /^Reveal reason/ }).first().click();
  ok("human: all found state", await p.getByText("All 6 reasons found").isVisible());
  await p.getByRole("button", { name: /Open photo/ }).first().click(); await p.waitForTimeout(400);
  ok("human: photo opens in the viewer", await p.getByRole("dialog", { name: "Photo viewer" }).isVisible());
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  await p.getByRole("button", { name: "Send a virtual hug" }).scrollIntoViewIfNeeded(); await p.getByRole("button", { name: "Send a virtual hug" }).click(); await p.waitForTimeout(3800);
  ok("human: virtual hug completes", await p.getByText("Held. For as long as you like.").isVisible());

  p = await page(b);
  await open(p, "partners-in-crime");
  await p.getByRole("button", { name: "High five" }).click(); await p.waitForTimeout(1600);
  ok("crime: high five lands", await p.getByText("Boom. Official.").first().isVisible());
  const joke = p.getByRole("button", { name: /Great Carrom Incident/ }); await joke.scrollIntoViewIfNeeded(); await joke.click();
  ok("crime: joke reveals its punchline", (await joke.getAttribute("aria-expanded")) === "true" && await p.getByText("You still owe me a rematch.").isVisible());
  await p.getByRole("button", { name: "Say cheese" }).scrollIntoViewIfNeeded(); await p.getByRole("button", { name: "Say cheese" }).click(); await p.waitForTimeout(3600);
  ok("crime: selfie completes", await p.getByText("Framed forever").isVisible());

  p = await page(b);
  await open(p, "little-birthday-surprise");
  const g = p.getByRole("button", { name: /^Gift 1/ }); await g.scrollIntoViewIfNeeded(); await g.click();
  ok("birthday: gift opens", await p.getByText("One night of anything-you-want, on me.").isVisible());
  const wish = p.getByRole("button", { name: /Make a Wish/i }); await wish.scrollIntoViewIfNeeded(); await wish.click({ force: true }); await p.waitForTimeout(800);
  ok("birthday: candle goes out with a confirmation", await p.getByText("Wish made. May every part of it come true.").first().isVisible());
  ok("birthday: wish hearts present", await p.getByRole("button", { name: /^Reveal wish \d of 4$/ }).count() === 4);

  p = await page(b);
  await open(p, "sorry-my-favourite-person");
  ok("sorry: asks for no answer (no Yes/No controls)", await p.getByRole("button", { name: /^(yes|no|forgive)/i }).count() === 0);
  ok("sorry: says they owe nothing", await p.getByText("You don't owe me an answer.").count() > 0);

  p = await page(b);
  await open(p, "reasons-youre-special");
  ok("reasons: reasons appear after the gift opens", await p.getByRole("button", { name: /^Reveal reason \d+ of 8$/ }).count() === 8);
  ok("reasons: character surprise waits until every heart is found", await p.getByText("You found them all").count() === 0);
  for (let i = 0; i < 8; i++) await p.getByRole("button", { name: /^Reveal reason/ }).first().click();
  await p.waitForTimeout(500);
  ok("reasons: surprise after all found", await p.getByText("There are a hundred more.").first().isVisible());

  // ---- Layouts at every required width, no clipping or sideways scroll ----
  for (const w of [320, 375, 390, 430, 768, 1024, 1440, 1920]) {
    p = await page(b, { viewport: { width: w, height: w >= 1024 ? 900 : 844 } });
    const bad = [];
    for (const s of SLUGS) {
      await open(p, s);
      await p.evaluate(() => window.scrollTo(0, 99999)); await p.waitForTimeout(250);
      const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      const clipped = await p.evaluate(() => [...document.querySelectorAll('[role="img"] img, .char-frame')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.left < -2 || r.right > innerWidth + 2); }).length);
      if (ov > 0 || clipped > 0) bad.push(`${s}:${ov}/${clipped}`);
    }
    ok(`layout ${w}px: no horizontal overflow or clipped characters`, bad.length === 0, bad.join(","));
  }

  // ---- Reduced motion: still, complete, interactive ----
  p = await page(b, { reducedMotion: "reduce" });
  await open(p, "will-you-be-mine");
  ok("reduced: floating decoration removed", await p.evaluate(() => [...document.querySelectorAll(".floaters")].every((e) => getComputedStyle(e).display === "none")));
  ok("reduced: characters do not animate", await p.evaluate(() => [...document.querySelectorAll(".char")].every((e) => getComputedStyle(e).animationName === "none")));
  await p.getByRole("button", { name: "Yes", exact: true }).scrollIntoViewIfNeeded(); await p.getByRole("button", { name: "Yes", exact: true }).click();
  ok("reduced: question still works", await p.getByText("You said yes!").isVisible());
  p = await page(b, { reducedMotion: "reduce" });
  await open(p, "my-favourite-human");
  await p.getByRole("button", { name: "Send a virtual hug" }).scrollIntoViewIfNeeded(); await p.getByRole("button", { name: "Send a virtual hug" }).click(); await p.waitForTimeout(300);
  ok("reduced: virtual hug jumps to the finished pose", await p.getByText("Held. For as long as you like.").isVisible());

  // ---- Missing character assets: page stays complete, no broken images ----
  p = await page(b);
  await p.route("**/assets/v3/**", (r) => r.abort());
  await open(p, "will-you-be-mine");
  ok("missing art: story text still present", await p.getByText("Flowers, because words weren't enough").count() > 0 && await p.getByRole("button", { name: "Yes", exact: true }).count() === 1);
  ok("missing art: no broken character images left visible", await p.evaluate(() => [...document.querySelectorAll(".char-frame")].length === 0));

  // ---- Invalid routes ----
  p = await page(b);
  const r1 = await p.goto(`${BASE}/preview/not-a-template`);
  ok("invalid preview slug is a 404", r1.status() === 404);
  const r2 = await p.goto(`${BASE}/create/not-a-template`);
  ok("invalid studio id is a 404", r2.status() === 404);

  // ---- Cleanup: leaving mid-sequence leaves no errors ----
  p = await page(b);
  await open(p, "partners-in-crime");
  await p.getByRole("button", { name: "High five" }).click();
  await p.goto(`${BASE}/`, { waitUntil: "networkidle" }); await p.waitForTimeout(800);
  ok("cleanup: navigating away mid-animation is clean", p.errs.length === 0, JSON.stringify(p.errs));

  // ---- Studio: fields per template, live customisation, drafts ----
  p = await page(b, { viewport: { width: 1440, height: 900 } });
  await p.goto(`${BASE}/create/reasons-youre-special`, { waitUntil: "networkidle" }); await p.waitForTimeout(1200);
  await p.getByRole("button", { name: /Photographs/ }).first().click(); await p.waitForTimeout(300);
  ok("studio: sample content is labelled", await p.getByText("Sample art, not published").count() > 0);
  await p.getByRole("button", { name: /Messages/ }).first().click(); await p.waitForTimeout(300);
  ok("studio: shows only this template's fields", await p.getByLabel("Reasons").count() === 1 && await p.getByLabel("Your question").count() === 0);
  await p.getByLabel("Reasons").fill("Short list one\nShort list two"); await p.waitForTimeout(900);
  const live = p.frameLocator('section[aria-label="Live preview"] iframe');
  await live.locator('button[aria-label="Tap to open the gift"]').click({ force: true }); await p.waitForTimeout(600);
  ok("studio: live preview follows edits (2 reasons, 2 hearts)", await live.getByRole("button", { name: /^Reveal reason \d of 2$/ }).count() === 2);
  await p.getByRole("button", { name: /Details/ }).first().click(); await p.waitForTimeout(300);
  await p.getByLabel("Recipient name").fill("Zoya"); await p.waitForTimeout(700);
  ok("studio: recipient appears in the live preview", await live.getByText("for Zoya").count() > 0);
  await p.locator("header").getByRole("button", { name: "Save draft" }).click(); await p.waitForTimeout(400);
  await p.reload({ waitUntil: "networkidle" }); await p.waitForTimeout(1200);
  const rn = await p.getByLabel("Recipient name").inputValue();
  await p.getByRole("button", { name: /Messages/ }).first().click(); await p.waitForTimeout(300);
  ok("studio: draft restored after reload", rn === "Zoya" && (await p.getByLabel("Reasons").inputValue()).startsWith("Short list one"));
  const sw = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok("studio: no horizontal overflow (desktop)", sw <= 0);
  p = await page(b, { viewport: { width: 390, height: 844 } });
  await p.goto(`${BASE}/create/will-you-be-mine`, { waitUntil: "networkidle" }); await p.waitForTimeout(1000);
  await p.getByRole("button", { name: /This experience/ }).first().click(); await p.waitForTimeout(300);
  const q1 = await p.getByLabel("Your question").count();
  await p.getByRole("button", { name: /Messages/ }).first().click(); await p.waitForTimeout(300);
  ok("studio: proposal fields present", q1 === 1 && await p.getByLabel("Reply to Not yet").count() === 1);
  ok("studio: no horizontal overflow (mobile)", (await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);

  await b.close();
  console.log(fails ? `\n${fails} FAILED` : "\nall passed");
  process.exit(fails ? 1 : 0);
})();
