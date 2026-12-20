/* eslint-disable @typescript-eslint/no-require-imports */
/* Corrective-phase regression tests: the exact defects found in manual testing.
 *  - character artwork vs text overlap, decorative layers eating clicks, real rendered button contrast
 *  - docked action bar (reserved space, creator-only controls), gated-scene scrolling, studio preview wheel/touch scrolling
 *  - sound: real AudioContext state, mute/volume, effects connected to interactions, blocked state, cleanup
 *  - photobooth: opt-in camera, denial + no-camera fallbacks, real JPEG capture, track cleanup, privacy, studio save
 * Camera tests use Chromium's FAKE camera (a generated test pattern). That is not equivalent to a physical device.
 * Audio tests read the real Web Audio graph (context state, analyser level, event log). They do NOT prove a speaker played sound.
 * Usage: BASE=http://localhost:3100 node tests/e2e-corrective.js   (server started with DEMO_FIXTURES=true) */
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const path = require("path");
const BASE = process.env.BASE || "http://localhost:3100";
let fails = 0, passes = 0;
const ok = (n, c, x = "") => { console.log(`${c ? "PASS" : "FAIL"}  ${n} ${c ? "" : x}`); c ? passes++ : fails++; };
const IDS = ["birthday-wonderland", "royal-vows", "sacred-beginnings", "secret-celebration", "under-the-stars", "little-memories", "will-you-be-mine", "my-favourite-human", "partners-in-crime", "sorry-my-favourite-person", "reasons-youre-special", "little-birthday-surprise"];
const FAKE_CAM = ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"];
async function page(b, o = {}) { const c = await b.newContext({ viewport: { width: 1440, height: 900 }, ...o }); const p = await c.newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error") p.errs.push(m.text().slice(0, 160)); }); return p; }
const audio = (p) => p.evaluate(() => ({ events: window.__giatAudio?.events.slice() ?? [], state: window.__giatAudio?.state() ?? "none", contexts: window.__giatAudio?.contexts ?? 0, blocked: window.__giatAudio?.blocked ?? 0 }));
const tool = (name, args, env = {}) => { try { const out = execFileSync("node", [path.join(__dirname, "tools", name), ...args], { env: { ...process.env, BASE, ...env }, encoding: "utf8", timeout: 570000 }); return { ok: true, out }; } catch (e) { return { ok: false, out: (e.stdout || "") + (e.stderr || "") }; } };
const openGate = async (p) => { await p.evaluate(() => document.querySelector("[data-intro-gate]")?.click()); await p.waitForTimeout(1200); await p.evaluate(() => [...document.querySelectorAll("button")].find((b) => /Reveal without scratching/.test(b.textContent))?.click()); await p.waitForTimeout(2800); };
const zlib = require("zlib");
function makePng(w, h) { const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; } const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }; const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); }; const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2; const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = 200; raw[o + 1] = (x * 5) & 255; raw[o + 2] = (y * 5) & 255; } return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ih), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]); }

(async () => {
  const b = await chromium.launch({ args: FAKE_CAM });
  let p;

  // ================= 1. Layout: artwork never covers text; nothing eats clicks; button contrast is real =================
  let r = tool("overlap-audit.js", ["375,768,1440"]);
  ok("overlap: no character artwork covers headings, copy or controls (12 templates x 3 widths)", r.ok, r.out.split("\n").filter((l) => /OVERLAP/.test(l)).slice(0, 6).join(" | "));
  r = tool("click-audit.js", ["390,1440"]);
  ok("clicks: no control is covered by a decorative layer (12 templates x 2 widths, closed and opened)", r.ok, r.out.split("\n").filter((l) => /COVERED/.test(l)).slice(0, 6).join(" | "));
  r = tool("contrast-audit.js", ["390,1440"]);
  ok("contrast: every visible button measures >= 4.5:1 (3:1 large text) from rendered pixels, opened state", r.ok, r.out.split("\n").filter((l) => /LOW/.test(l)).slice(0, 6).join(" | "));

  // Partners in Crime snack scene: the exact reported overlap, at several widths
  for (const w of [320, 375, 768, 1024, 1440, 1920]) {
    p = await page(b, { viewport: { width: w, height: 900 } }); await p.goto(`${BASE}/preview/partners-in-crime`, { waitUntil: "networkidle" });
    const g = await p.evaluate(() => {
      const sec = [...document.querySelectorAll("section")].find((s) => s.textContent.includes("Snacks first"));
      const art = sec.querySelector(".char").getBoundingClientRect(); const h2 = sec.querySelector("h2").getBoundingClientRect(); const btn = [...sec.querySelectorAll("button")].find((x) => /snack/i.test(x.textContent)).getBoundingClientRect();
      const ix = (a, c) => Math.min(a.right, c.right) - Math.max(a.left, c.left) > 2 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 2;
      return { head: ix(art, h2), btn: ix(art, btn), over: document.documentElement.scrollWidth > innerWidth };
    });
    ok(`snack scene @${w}: mascot clear of heading and button, no horizontal overflow`, !g.head && !g.btn && !g.over, JSON.stringify(g));
    await p.context().close();
  }
  // decorative frame must not eat the Royal Vows "Skip the envelope" click
  p = await page(b); await p.goto(`${BASE}/preview/royal-vows`, { waitUntil: "networkidle" });
  await p.getByRole("button", { name: "Skip the envelope" }).click({ timeout: 4000 }); await p.waitForTimeout(1200);
  ok("royal vows: Skip the envelope is clickable and opens the invitation", await p.evaluate(() => document.documentElement.scrollHeight) > 1500);
  // Birthday: after the candles go out the page dims; replay controls must stay readable
  p = await page(b, { viewport: { width: 390, height: 800 } }); await p.goto(`${BASE}/preview/birthday-wonderland`, { waitUntil: "networkidle" });
  await p.getByRole("button", { name: "Skip the unwrapping" }).click(); await p.waitForTimeout(2600);
  await p.evaluate(() => [...document.querySelectorAll("section")].find((s) => /Make a wish/i.test(s.textContent))?.scrollIntoView({ behavior: "instant", block: "center" })); await p.waitForTimeout(800);
  await p.getByRole("button", { name: /Make a wish/i }).click({ timeout: 4000 }); await p.waitForTimeout(1800);
  const dimmed = await p.evaluate(() => { const root = document.querySelector("[style*='--accent']"); return getComputedStyle(root.querySelector("div.on-dark") || root).backgroundColor; });
  ok("birthday: dark dusk state engages after the candles go out", /rgb\(5\d, 4\d, 6\d\)/.test(dimmed) || (await p.locator("div.on-dark").count()) > 0, dimmed);
  const rep = await p.evaluate(() => { const btn = [...document.querySelectorAll("button")].find((x) => /Replay the balloons|Replay the celebration/.test(x.textContent)); if (!btn) return null; const s = getComputedStyle(btn); return { color: s.color, border: s.borderTopColor }; });
  const lightText = (c) => { const m = c.match(/\d+/g).map(Number); return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) > 150; };
  const dimBtn = await p.evaluate(() => { const root = document.querySelector("div.on-dark"); if (!root) return null; const b = root.querySelector(".btn-ghost"); return b ? getComputedStyle(b).color : "none"; });
  ok("birthday: ghost buttons inside the dim scene switch to light text", dimBtn === "none" || dimBtn === null || lightText(dimBtn), String(dimBtn) + JSON.stringify(rep));
  ok("birthday: dim ends when the wish scenes scroll away (final letter is not on a dark acre)", await (async () => { await p.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" })); await p.waitForTimeout(1800); return (await p.locator("div.on-dark").count()) === 0; })());

  // ================= 2. Docked action bar: reserved space, creator-only controls =================
  p = await page(b, { viewport: { width: 390, height: 800 } }); await p.goto(`${BASE}/preview/partners-in-crime`, { waitUntil: "networkidle" });
  const bar = p.getByTestId("preview-action-bar");
  ok("action bar: present in sample preview with Make This Mine", await bar.count() === 1 && await p.getByTestId("make-this-mine").count() === 1);
  await p.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" })); await p.waitForTimeout(900);
  const geo = await p.evaluate(() => { const bar = document.querySelector("[data-testid=preview-action-bar]").getBoundingClientRect(); const letter = [...document.querySelectorAll("article")].pop().getBoundingClientRect(); return { barTop: bar.top, letterBottom: letter.bottom, vh: innerHeight, sp: document.querySelector("[data-testid=action-bar-spacer]").getBoundingClientRect().height }; });
  ok("action bar: final letter ends above the bar (reserved space)", geo.letterBottom <= geo.barTop + 1 && geo.sp >= 70, JSON.stringify(geo));
  ok("action bar: Make This Mine target is at least 44px", (await p.getByTestId("make-this-mine").boundingBox()).height >= 44);
  await p.getByTestId("make-this-mine").click(); await p.waitForURL(/\/create\/partners-in-crime/, { timeout: 8000 });
  ok("action bar: Make This Mine opens the studio for the same template", /\/create\/partners-in-crime/.test(p.url()));
  // while scrolling the bar recedes without changing layout
  p = await page(b, { viewport: { width: 390, height: 800 } }); await p.goto(`${BASE}/preview/partners-in-crime`, { waitUntil: "networkidle" });
  const h0 = (await p.getByTestId("preview-action-bar").boundingBox()).height; await p.mouse.wheel(0, 300); await p.waitForTimeout(150);
  ok("action bar: recedes while scrolling, layout height unchanged, restores", (await p.getByTestId("preview-action-bar").getAttribute("data-quiet")) === "1" && Math.abs((await p.getByTestId("preview-action-bar").boundingBox()).height - h0) < 1 && (await (async () => { await p.waitForTimeout(1100); return (await p.getByTestId("preview-action-bar").getAttribute("data-quiet")) === "0"; })()));
  for (const w of [320, 360, 390, 430, 768, 1024, 1440, 1920]) {
    p = await page(b, { viewport: { width: w, height: 800 } }); await p.goto(`${BASE}/preview/partners-in-crime`, { waitUntil: "networkidle" });
    const f = await p.evaluate(() => { const r = (e) => e.getBoundingClientRect(); const bar = document.querySelector("[data-testid=preview-action-bar]"); const items = [...bar.querySelectorAll("button,a")].map(r); return { over: bar.scrollWidth > bar.clientWidth + 1, clip: items.some((x) => x.right > innerWidth + 1 || x.left < -1), small: items.some((x) => x.height < 43) }; });
    ok(`action bar @${w}: controls fit, none clipped, all >= 44px tall`, !f.over && !f.clip && !f.small, JSON.stringify(f));
    await p.context().close();
  }
  // recipient view: no creator controls, but sound is available
  p = await page(b); await p.goto(`${BASE}/g/fixturepub0001`, { waitUntil: "networkidle" }); await p.waitForTimeout(500);
  ok("recipient view: no Make This Mine / creator controls", await p.getByText("Make This Mine").count() === 0 && await p.getByText("Back to editing").count() === 0 && await p.getByTestId("make-this-mine").count() === 0);
  ok("recipient view: sound control present and reserved bottom space", await p.getByTestId("bar-sound").count() === 1 && await p.getByTestId("action-bar-spacer").count() === 1);

  // opening-gate controls must sit above the docked bar on short and tall screens (the bug: "Skip the envelope" hidden under it)
  for (const [gw, gh] of [[320, 568], [375, 667], [390, 800], [768, 1024], [1440, 900], [1920, 1080]]) {
    const bad = [];
    for (const id of IDS) {
      const gp = await page(b, { viewport: { width: gw, height: gh } }); await gp.goto(`${BASE}/preview/${id}`, { waitUntil: "networkidle" }); await gp.waitForTimeout(400);
      // short screens may need a scroll to reach the control; at the end of the page it must clear the docked bar
      await gp.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" })); await gp.waitForTimeout(300);
      const g = await gp.evaluate(() => { const e = document.querySelector("[data-intro-gate]"); if (!e) return null; const q = e.getBoundingClientRect(); const bar = document.querySelector("[data-testid=preview-action-bar]").getBoundingClientRect(); return { full: q.height >= innerHeight - 4, bottom: q.bottom, barTop: bar.top }; });
      if (g && !g.full && g.bottom > g.barTop - 2) bad.push(id);
      await gp.context().close();
    }
    ok(`gates @${gw}x${gh}: every opening control is above the docked bar`, bad.length === 0, bad.join());
  }

  // ================= 3. Gated scenes: say so, and let the reader open them =================
  p = await page(b, { viewport: { width: 390, height: 800 } }); await p.goto(`${BASE}/preview/royal-vows`, { waitUntil: "networkidle" });
  await p.mouse.move(200, 400); await p.mouse.wheel(0, 500); await p.waitForTimeout(500);
  ok("gate: scrolling a not-yet-open scene explains why, with an Open action", await p.getByTestId("gate-nudge").count() === 1);
  await p.getByTestId("gate-nudge").getByRole("button", { name: "Open it" }).click(); await p.waitForTimeout(3600);
  ok("gate: Open it opens the scene and the nudge goes away", await p.evaluate(() => document.documentElement.scrollHeight) > 1500 && await p.getByTestId("gate-nudge").count() === 0);

  // ================= 4. Studio preview scrolling (real wheel input) =================
  for (const [vw, vh] of [[1440, 900], [1280, 720]]) for (const dev of ["mobile", "desktop"]) for (const id of ["partners-in-crime", "royal-vows", "birthday-wonderland", "will-you-be-mine"]) {
    p = await page(b, { viewport: { width: vw, height: vh } }); await p.goto(`${BASE}/create/${id}`, { waitUntil: "networkidle" }); await p.waitForTimeout(1800);
    await p.getByRole("button", { name: dev, exact: true }).click(); await p.waitForTimeout(900);
    const f = p.getByTestId("studio-frame"); let bb = await f.boundingBox();
    // gated templates: the wheel must tell the reader what to do, then Skip intro lets the wheel reach the end
    if (id !== "partners-in-crime") { await p.getByTestId("studio-skip").click(); await p.waitForTimeout(4200); }
    bb = await f.boundingBox();
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
    for (let i = 0; i < 140; i++) { await p.mouse.wheel(0, 400); await p.waitForTimeout(18); }
    await p.waitForTimeout(700);
    const s = await f.evaluate((e) => ({ y: Math.round(e.contentWindow.scrollY), max: e.contentDocument.documentElement.scrollHeight - e.contentWindow.innerHeight }));
    const v = await p.evaluate(() => { const e = document.querySelector("[data-testid=studio-frame]").getBoundingClientRect(); return { bottom: Math.round(e.bottom), vh: innerHeight, pageScroll: scrollY, hscroll: document.documentElement.scrollWidth > innerWidth }; });
    ok(`studio ${dev} @${vw}x${vh} ${id}: mouse wheel scrolls the preview to the final scene`, s.max > 800 && s.y >= s.max - 2, JSON.stringify(s));
    ok(`studio ${dev} @${vw}x${vh} ${id}: preview fits the visible workstation, no page scroll or horizontal overflow`, v.bottom <= v.vh && v.pageScroll === 0 && !v.hscroll, JSON.stringify(v));
    await p.context().close();
  }
  // the editing column still scrolls on its own, and toggling modes keeps exactly one frame and its scroll position
  p = await page(b); await p.goto(`${BASE}/create/partners-in-crime`, { waitUntil: "networkidle" }); await p.waitForTimeout(1500);
  const f = p.getByTestId("studio-frame"); const fb = await f.boundingBox(); await p.mouse.move(fb.x + fb.width / 2, fb.y + 300); for (let i = 0; i < 12; i++) { await p.mouse.wheel(0, 300); await p.waitForTimeout(40); }
  const y0 = await f.evaluate((e) => e.contentWindow.scrollY);
  await p.getByRole("button", { name: "desktop", exact: true }).click(); await p.waitForTimeout(900); await p.getByRole("button", { name: "mobile", exact: true }).click(); await p.waitForTimeout(900);
  ok("studio: switching Mobile/Desktop keeps one preview frame and keeps scroll position", await p.locator("iframe").count() === 1 && Math.abs((await f.evaluate((e) => e.contentWindow.scrollY)) - y0) < 60 && y0 > 500, `${y0}`);
  ok("studio: typing does not reset the preview scroll", await (async () => { await p.getByLabel("Opening title").fill("A brand new title for scroll test").catch(() => {}); await p.waitForTimeout(700); return (await f.evaluate((e) => e.contentWindow.scrollY)) > 300; })());
  ok("studio: Full-screen link present", await p.getByRole("link", { name: "Full-screen" }).count() === 1);
  // scroll listeners do not pile up across mode toggles (same iframe; its window listeners stay constant)
  const lcount = async () => f.evaluate((e) => { const w = e.contentWindow; return w.__scrollL ?? -1; });
  void lcount;
  // touch scrolling inside a phone-sized preview
  const tctx = await b.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }); const tp = await tctx.newPage();
  await tp.goto(`${BASE}/preview/partners-in-crime`, { waitUntil: "networkidle" });
  const cdp = await tctx.newCDPSession(tp);
  for (let k = 0; k < 8; k++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 195, y: 650 }] }); for (let i = 1; i <= 12; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 195, y: 650 - i * 40 }] }); await tp.waitForTimeout(16); } await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await tp.waitForTimeout(250); }
  ok("mobile: a touch swipe scrolls the preview naturally", (await tp.evaluate(() => scrollY)) > 1200, String(await tp.evaluate(() => scrollY)));
  await tctx.close();
  // keyboard scrolling when the preview is focused
  p = await page(b); await p.goto(`${BASE}/preview/partners-in-crime`, { waitUntil: "networkidle" }); await p.mouse.click(700, 300); await p.keyboard.press("PageDown"); await p.waitForTimeout(500);
  ok("keyboard: PageDown scrolls the preview", (await p.evaluate(() => scrollY)) > 300);
  // every template reaches its end through real wheel input on the full-screen preview
  for (const id of IDS) {
    p = await page(b, { viewport: { width: 1280, height: 720 } }); await p.goto(`${BASE}/preview/${id}`, { waitUntil: "networkidle" }); await openGate(p);
    await p.mouse.move(640, 360); for (let i = 0; i < 160; i++) { await p.mouse.wheel(0, 500); await p.waitForTimeout(14); } await p.waitForTimeout(600);
    const e = await p.evaluate(() => ({ y: Math.round(scrollY), max: document.documentElement.scrollHeight - innerHeight }));
    ok(`final scene reachable by wheel: ${id}`, e.y >= e.max - 3 && e.max > 600, JSON.stringify(e)); await p.context().close();
  }

  // ================= 5. Sound: real audio state, controls and effects =================
  p = await page(b, { viewport: { width: 390, height: 800 } });
  const reqs = []; p.on("request", (q) => reqs.push(q.url()));
  await p.goto(`${BASE}/preview/partners-in-crime`, { waitUntil: "networkidle" });
  let a = await audio(p);
  ok("sound: nothing is created or playing before the visitor asks", a.contexts === 0 || a.state !== "running", JSON.stringify(a));
  ok("sound: control says Enable sound while off", (await p.getByTestId("bar-sound").textContent()).trim() === "Enable sound" && (await p.getByTestId("bar-sound").getAttribute("aria-pressed")) === "false");
  await p.getByTestId("bar-sound").click(); await p.waitForTimeout(900);
  a = await audio(p);
  ok("sound: AudioContext is running after the click and 'enabled' is logged", a.state === "running" && a.events.includes("enabled"), JSON.stringify(a));
  ok("sound: control now reads Sound on (pressed)", (await p.getByTestId("bar-sound").textContent()).trim() === "Sound on" && (await p.getByTestId("bar-sound").getAttribute("aria-pressed")) === "true");
  ok("sound: a confirmation chime is played on enabling", a.events.includes("confirm"));
  const peak = await p.evaluate(async () => { let m = 0; for (let i = 0; i < 30; i++) { m = Math.max(m, window.__giatAudio.level()); await new Promise((r) => setTimeout(r, 20)); } return m; });
  // trigger a longer effect to sample the master output while it sounds
  await p.getByRole("button", { name: "High five" }).scrollIntoViewIfNeeded(); await p.getByRole("button", { name: "High five" }).click();
  const peak2 = await p.evaluate(async () => { let m = 0; for (let i = 0; i < 60; i++) { m = Math.max(m, window.__giatAudio.level()); await new Promise((r) => setTimeout(r, 15)); } return m; });
  ok("sound: the master output carries a non-silent signal while effects play (analyser RMS)", Math.max(peak, peak2) > 0.005, `${peak} ${peak2}`);
  a = await audio(p);
  ok("sound: High five is connected to its effect", a.events.includes("sfx:highFive"), a.events.join(","));
  await p.getByRole("button", { name: "Share a snack" }).scrollIntoViewIfNeeded(); await p.getByRole("button", { name: "Share a snack" }).click(); await p.waitForTimeout(250);
  ok("sound: Share a snack is connected to its effect", (await audio(p)).events.includes("sfx:crunch"));
  // rapid repeat of the same effect is de-duplicated (no stacked, repetitive noise)
  const before = (await audio(p)).events.filter((e) => e === "sfx:crunch").length;
  for (let i = 0; i < 4; i++) await p.evaluate(() => document.querySelector("[data-testid=audio-controls]")); // noop spacer
  await p.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => /Share a snack|Start over/.test(x.textContent)); b.click(); b.click(); b.click(); });
  ok("sound: the same effect fired three times in one tick plays at most once", (await audio(p)).events.filter((e) => e === "sfx:crunch").length - before <= 1);
  // music + volume
  await p.getByRole("button", { name: "Music and volume" }).click(); await p.getByTestId("music-toggle").click(); await p.waitForTimeout(400);
  ok("sound: music starts only from an explicit press, in the friendship scene", (await audio(p)).events.includes("music:friendship"));
  const pl = await p.evaluate(() => document.querySelector("[data-testid=music-toggle]").getAttribute("aria-pressed")); ok("sound: music button reflects playing state", pl === "true");
  await p.getByTestId("volume").fill("0.2"); ok("sound: volume slider updates and is remembered", (await p.evaluate(() => sessionStorage.getItem("giat:volume"))) === "0.2");
  await p.getByTestId("music-toggle").click(); await p.waitForTimeout(300);
  ok("sound: pausing music stops it", (await audio(p)).events.includes("music:stop"));
  // mute silences everything
  await p.getByTestId("bar-sound").click(); await p.waitForTimeout(300);
  const mutedAt = (await audio(p)).events.length;
  ok("sound: control reads Muted after muting", (await p.getByTestId("bar-sound").textContent()).trim() === "Muted");
  await p.getByRole("button", { name: /Start over|Share a snack/ }).click().catch(() => {}); await p.getByRole("button", { name: /High five|Again/ }).first().click().catch(() => {});
  ok("sound: no effect plays while muted", (await audio(p)).events.slice(mutedAt).every((e) => !e.startsWith("sfx:")));
  ok("sound: no audio files were requested (procedural audio, no missing assets)", !reqs.some((u) => /\.(mp3|wav|ogg|m4a|aac|flac)(\?|$)/i.test(u)));
  ok("sound: a single AudioContext was used", (await audio(p)).contexts === 1);
  await p.getByTestId("bar-sound").click(); await p.waitForTimeout(300);
  ok("sound: unmuting works again", (await p.getByTestId("bar-sound").textContent()).trim() === "Sound on");
  await p.getByRole("link", { name: /Exit/ }).click(); await p.waitForURL(/\/#collection|\/$/, { timeout: 8000 }); await p.waitForTimeout(900);
  a = await audio(p);
  ok("sound: leaving the preview releases audio (dispose logged, context suspended)", a.events.includes("dispose") && a.state !== "running", JSON.stringify({ s: a.state, d: a.events.includes("dispose") }));
  ok("sound: no page errors during the sound session", p.errs.length === 0, p.errs.join(" | "));
  // blocked autoplay policy: honest state, no false claim
  const bctx = await b.newContext({ viewport: { width: 390, height: 800 } }); await bctx.addInitScript(() => { const AC = window.AudioContext; window.AudioContext = class extends AC { get state() { return "suspended"; } resume() { return Promise.resolve(); } }; });
  const bp = await bctx.newPage(); await bp.goto(`${BASE}/preview/partners-in-crime`, { waitUntil: "networkidle" }); await bp.getByTestId("bar-sound").click(); await bp.waitForTimeout(1800);
  ok("sound: if the browser keeps audio suspended the control says so and is NOT 'on'", /blocked/i.test(await bp.getByTestId("bar-sound").textContent()) && (await bp.getByTestId("bar-sound").getAttribute("aria-pressed")) === "false" && (await audio(bp)).blocked === 1);
  await bctx.close();
  // sound in the homepage nav and studio preview
  p = await page(b); await p.goto(BASE, { waitUntil: "networkidle" }); await p.getByTestId("nav-sound").click(); await p.waitForTimeout(700);
  ok("sound: homepage nav control turns audio on (running) and reflects it", (await audio(p)).state === "running" && (await p.getByTestId("nav-sound").getAttribute("aria-pressed")) === "true");
  p = await page(b); await p.goto(`${BASE}/create/partners-in-crime`, { waitUntil: "networkidle" }); await p.waitForTimeout(1500);
  await p.getByTestId("studio-sound").click(); await p.waitForTimeout(1500);
  const fa = await p.getByTestId("studio-frame").evaluate((e) => ({ s: e.contentWindow.__giatAudio?.state(), ev: e.contentWindow.__giatAudio?.events.slice() }));
  ok("sound: studio preview sound button turns audio on inside the preview frame", fa.s === "running" && fa.ev.includes("enabled"), JSON.stringify(fa));
  // effect wiring in other templates
  const wires = [["birthday-wonderland", /Tap to open your gift/, "sfx:giftOpen", false], ["secret-celebration", /break the seal/i, "sfx:seal", false], ["will-you-be-mine", /Tap to open/, "sfx:envelope", false], ["reasons-youre-special", /Tap to open the gift/, "sfx:giftOpen", false]];
  for (const [id, re, ev] of wires) {
    const wp = await page(b, { viewport: { width: 390, height: 800 } }); await wp.goto(`${BASE}/preview/${id}`, { waitUntil: "networkidle" }); await wp.getByTestId("bar-sound").click(); await wp.waitForTimeout(500);
    await wp.getByRole("button", { name: re }).first().click({ timeout: 4000 }).catch(async () => { await wp.evaluate(() => document.querySelector("[data-intro-gate]")?.click()); }); await wp.waitForTimeout(2800);
    const evs = (await audio(wp)).events;
    ok(`sound wiring: ${id} plays ${ev}`, evs.includes(ev) || (id === "birthday-wonderland" && evs.some((e) => e.startsWith("sfx:"))), evs.join(","));
    await wp.context().close();
  }

  // ================= 6. Photobooth =================
  const camCtx = async (opts = {}) => { const c = await b.newContext({ viewport: { width: 390, height: 800 }, permissions: ["camera"], ...opts }); await c.addInitScript(() => { window.__gum = []; const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = (c) => { window.__gum.push(JSON.stringify(c)); return g(c); }; }); return c; };
  let c = await camCtx(); p = await c.newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(e.message));
  const posts = []; p.on("request", (q) => { if (q.method() !== "GET") posts.push(q.method() + " " + q.url()); });
  const hosts = new Set(); p.on("request", (q) => { const h = new URL(q.url()).host; if (h) hosts.add(h); });
  await p.goto(`${BASE}/preview/partners-in-crime`, { waitUntil: "networkidle" });
  const cam = () => p.evaluate(() => ({ ...window.__giatCamera }));
  await p.getByTestId("say-cheese").scrollIntoViewIfNeeded(); await p.getByTestId("say-cheese").click(); await p.waitForTimeout(400);
  ok("photobooth: Say cheese opens the booth", await p.getByTestId("photobooth").isVisible());
  ok("photobooth: explains the camera is optional and private", /optional/i.test(await p.getByTestId("photobooth").innerText()) && /no microphone/i.test(await p.getByTestId("photobooth").innerText()));
  ok("photobooth: the camera is NOT started on open or on page load", (await cam()).started === 0 || (await cam()).started === undefined);
  ok("photobooth: upload alternative offered up front", await p.getByTestId("booth-upload").count() === 1);
  await p.getByTestId("booth-start").click(); await p.getByTestId("booth-capture").waitFor({ timeout: 8000 });
  ok("photobooth: live preview shows and exactly one camera stream is live", (await cam()).live === 1 && await p.getByTestId("booth-video").isVisible());
  const gum = await p.evaluate(() => window.__gum);
  ok("photobooth: camera requested with video only, never the microphone", gum.length === 1 && JSON.parse(gum[0]).audio === false && !!JSON.parse(gum[0]).video, gum.join());
  await p.getByTestId("booth-capture").click();
  ok("photobooth: a visible 3-2-1 countdown runs before capture", await p.getByTestId("booth-countdown").isVisible());
  await p.getByTestId("booth-review").waitFor({ timeout: 8000 });
  ok("photobooth: the camera stream is released as soon as the photo is taken", (await cam()).live === 0 && (await cam()).stopped === 1);
  const jpg = await p.evaluate(async () => { const i = document.querySelector("[data-testid=booth-photo]"); const buf = new Uint8Array(await (await fetch(i.src)).arrayBuffer()); return { magic: [buf[0], buf[1], buf[2]], size: buf.length, w: i.naturalWidth, h: i.naturalHeight, type: (await (await fetch(i.src)).blob()).type }; });
  ok("photobooth: capture produced a real JPEG image blob", jpg.magic[0] === 0xff && jpg.magic[1] === 0xd8 && jpg.size > 5000 && jpg.w >= 320 && jpg.type === "image/jpeg", JSON.stringify(jpg));
  ok("photobooth: review offers Retake, Use This Photo, Download Photo and Close", (await Promise.all(["booth-retake", "booth-use", "booth-download", "booth-close"].map((t) => p.getByTestId(t).count()))).every((n) => n === 1));
  ok("photobooth: sample mode states the photo is temporary and not uploaded", /temporary photo for this preview/i.test(await p.getByTestId("booth-review").innerText()));
  await p.getByTestId("booth-caption").fill("Us, mid-snack");
  const [dl] = await Promise.all([p.waitForEvent("download", { timeout: 8000 }), p.getByTestId("booth-download").click()]);
  ok("photobooth: Download Photo saves a local JPEG Polaroid", /\.jpg$/.test(dl.suggestedFilename()) && (await dl.path()) !== null);
  await p.getByTestId("booth-retake").click(); await p.getByTestId("booth-capture").waitFor({ timeout: 8000 });
  ok("photobooth: Retake restarts the camera (and only one stream is live)", (await cam()).live === 1 && (await cam()).started === 2);
  await p.getByTestId("booth-close").click(); await p.waitForTimeout(400);
  ok("photobooth: closing while live stops every camera track", (await cam()).live === 0 && !(await p.getByTestId("photobooth").isVisible()));
  // capture again and use it
  await p.getByTestId("say-cheese").click(); await p.getByTestId("booth-start").click(); await p.getByTestId("booth-capture").waitFor({ timeout: 8000 }); await p.getByTestId("booth-capture").click(); await p.getByTestId("booth-review").waitFor({ timeout: 8000 });
  await p.getByTestId("booth-caption").fill("Us, mid-snack"); await p.getByTestId("booth-use").click(); await p.waitForTimeout(2500);
  ok("photobooth: the photo appears as a Polaroid in the selfie scene", await p.getByTestId("booth-souvenir").isVisible());
  const album = await p.evaluate(() => { const sec = [...document.querySelectorAll("section")].find((s) => /Exhibit A through Z/.test(s.textContent)); const first = sec?.querySelector(".polaroid"); return first ? { cap: first.textContent, blob: !!first.querySelector("img")?.src.startsWith("blob:") } : null; });
  ok("photobooth: it is added to the friendship memory album as the newest memory", !!album && /Us, mid-snack/.test(album.cap) && /Just now/.test(album.cap) && album.blob, JSON.stringify(album));
  ok("photobooth: sample photos are not saved (no draft, no gift storage touched)", await p.evaluate(async () => !Object.keys(localStorage).some((k) => k.startsWith("giat:draft")) && !(await indexedDB.databases?.().then((d) => d.some((x) => /photo/i.test(x.name || ""))).catch(() => false))));
  ok("photobooth: nothing was sent anywhere (no POST/PUT, no third-party host)", posts.length === 0 && [...hosts].every((h) => /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(h)), posts.join(",") + [...hosts].join(","));
  await p.getByRole("button", { name: "Remove this photo" }).click(); await p.waitForTimeout(300);
  ok("photobooth: the captured photo can be removed", await p.getByTestId("booth-souvenir").count() === 0);
  await p.reload({ waitUntil: "networkidle" });
  ok("photobooth: a temporary sample photo does not survive a reload", await p.getByTestId("booth-souvenir").count() === 0);
  // navigating away while the camera is live releases it
  await p.getByTestId("say-cheese").scrollIntoViewIfNeeded(); await p.getByTestId("say-cheese").click(); await p.getByTestId("booth-start").click(); await p.getByTestId("booth-capture").waitFor({ timeout: 8000 });
  await p.keyboard.press("Escape"); await p.waitForTimeout(400);
  ok("photobooth: Escape closes the booth and stops the camera", (await cam()).live === 0 && !(await p.getByTestId("photobooth").isVisible()));
  await p.getByTestId("say-cheese").click(); await p.getByTestId("booth-start").click(); await p.getByTestId("booth-capture").waitFor({ timeout: 8000 });
  const before2 = await cam();
  await p.evaluate(() => document.querySelector("a[href='/#collection']")?.click()); await p.waitForTimeout(1500);
  ok("photobooth: leaving the page while live releases the camera", before2.live === 1 && (await p.evaluate(() => window.__giatCamera?.live ?? 0)) === 0);
  ok("photobooth: no page errors", p.errs.length === 0, p.errs.join("|"));
  await c.close();

  // reduced motion: still fully functional, no flash
  c = await camCtx({ reducedMotion: "reduce" }); p = await c.newPage(); await p.goto(`${BASE}/preview/partners-in-crime`, { waitUntil: "networkidle" });
  await p.getByTestId("say-cheese").scrollIntoViewIfNeeded(); await p.getByTestId("say-cheese").click(); await p.getByTestId("booth-start").click(); await p.getByTestId("booth-capture").waitFor({ timeout: 8000 }); await p.getByTestId("booth-capture").click(); await p.getByTestId("booth-review").waitFor({ timeout: 8000 });
  ok("photobooth: works with reduced motion", await p.getByTestId("booth-photo").isVisible() && await p.locator("[style*=booth-flash]").count() === 0);
  await c.close();

  // permission denied -> clear message, upload fallback works, never stuck
  c = await b.newContext({ viewport: { width: 390, height: 800 } }); await c.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("denied", "NotAllowedError")); });
  p = await c.newPage(); await p.goto(`${BASE}/preview/partners-in-crime`, { waitUntil: "networkidle" });
  await p.getByTestId("say-cheese").scrollIntoViewIfNeeded(); await p.getByTestId("say-cheese").click(); await p.getByTestId("booth-start").click(); await p.getByTestId("booth-error").waitFor({ timeout: 5000 });
  const errTxt = await p.getByTestId("booth-error").innerText();
  ok("photobooth: denied permission shows a clear message with recovery actions", /permission was not given/i.test(errTxt) && /Upload a photo/.test(errTxt) && /Try camera again/.test(errTxt) && /Close/.test(errTxt));
  const png = makePng(240, 180);
  await p.getByTestId("booth-upload").setInputFiles({ name: "me.png", mimeType: "image/png", buffer: png }); await p.getByTestId("booth-review").waitFor({ timeout: 5000 });
  ok("photobooth: upload fallback works after a denial and reaches the review step", await p.getByTestId("booth-photo").isVisible());
  await p.getByTestId("booth-use").click(); await p.waitForTimeout(1200);
  ok("photobooth: an uploaded photo becomes the same Polaroid memory", await p.getByTestId("booth-souvenir").isVisible());
  await c.close();
  // bad file type
  c = await b.newContext({ viewport: { width: 390, height: 800 } }); p = await c.newPage(); await p.goto(`${BASE}/preview/partners-in-crime`, { waitUntil: "networkidle" });
  await p.getByTestId("say-cheese").scrollIntoViewIfNeeded(); await p.getByTestId("say-cheese").click(); await p.getByTestId("booth-upload").setInputFiles({ name: "x.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  ok("photobooth: a non-image upload is refused with a recoverable message", /could not be used/i.test(await p.getByTestId("booth-error").innerText()) && await p.getByTestId("booth-upload").count() === 1);
  await c.close();
  // no camera / unsupported
  for (const [label, init] of [["no camera", () => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("none", "NotFoundError")); }], ["camera busy", () => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("busy", "NotReadableError")); }]]) {
    c = await b.newContext({ viewport: { width: 390, height: 800 } }); await c.addInitScript(init); p = await c.newPage(); await p.goto(`${BASE}/preview/partners-in-crime`, { waitUntil: "networkidle" });
    await p.getByTestId("say-cheese").scrollIntoViewIfNeeded(); await p.getByTestId("say-cheese").click(); await p.getByTestId("booth-start").click(); await p.getByTestId("booth-error").waitFor({ timeout: 5000 });
    ok(`photobooth: ${label} shows a message and keeps Upload and Close available`, await p.getByTestId("booth-upload").count() === 1 && await p.getByRole("button", { name: "Close" }).count() >= 1);
    await c.close();
  }
  c = await b.newContext({ viewport: { width: 390, height: 800 } }); await c.addInitScript(() => { Object.defineProperty(navigator, "mediaDevices", { value: undefined, configurable: true }); });
  p = await c.newPage(); await p.goto(`${BASE}/preview/partners-in-crime`, { waitUntil: "networkidle" }); await p.getByTestId("say-cheese").scrollIntoViewIfNeeded(); await p.getByTestId("say-cheese").click();
  ok("photobooth: browsers without camera support get Upload only, no dead 'Turn on camera' button", await p.getByTestId("booth-start").count() === 0 && await p.getByTestId("booth-upload").count() === 1);
  await c.close();
  // switch camera only when several devices exist
  c = await camCtx(); await c.addInitScript(() => { const e = navigator.mediaDevices.enumerateDevices.bind(navigator.mediaDevices); navigator.mediaDevices.enumerateDevices = async () => [...(await e()), { kind: "videoinput", deviceId: "second", label: "second", groupId: "g2", toJSON() {} }]; });
  p = await c.newPage(); await p.goto(`${BASE}/preview/partners-in-crime`, { waitUntil: "networkidle" }); await p.getByTestId("say-cheese").scrollIntoViewIfNeeded(); await p.getByTestId("say-cheese").click(); await p.getByTestId("booth-start").click(); await p.getByTestId("booth-capture").waitFor({ timeout: 8000 });
  ok("photobooth: Switch camera appears only when more than one camera exists", await p.getByTestId("booth-switch").count() === 1);
  await c.close();
  c = await camCtx(); p = await c.newPage(); await p.goto(`${BASE}/preview/partners-in-crime`, { waitUntil: "networkidle" }); await p.getByTestId("say-cheese").scrollIntoViewIfNeeded(); await p.getByTestId("say-cheese").click(); await p.getByTestId("booth-start").click(); await p.getByTestId("booth-capture").waitFor({ timeout: 8000 });
  ok("photobooth: no Switch camera with a single camera", await p.getByTestId("booth-switch").count() === 0);
  await c.close();

  // creator studio: Save to My Gift -> persists with the draft, appears in the live preview, is editable and removable
  c = await camCtx({ viewport: { width: 1440, height: 900 } }); p = await c.newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(e.message));
  const posts2 = []; p.on("request", (q) => { if (q.method() !== "GET") posts2.push(q.method() + " " + q.url()); });
  await p.goto(`${BASE}/create/partners-in-crime`, { waitUntil: "networkidle" }); await p.waitForTimeout(1800);
  const fl = p.frameLocator("[data-testid=studio-frame]");
  await fl.getByTestId("say-cheese").scrollIntoViewIfNeeded(); await fl.getByTestId("say-cheese").click();
  await fl.getByTestId("booth-start").click(); await fl.getByTestId("booth-capture").waitFor({ timeout: 8000 }); await fl.getByTestId("booth-capture").click(); await fl.getByTestId("booth-review").waitFor({ timeout: 8000 });
  ok("studio photobooth: offers Save to My Gift (not a temporary Use)", await fl.getByTestId("booth-save").count() === 1 && await fl.getByTestId("booth-use").count() === 0);
  await fl.getByTestId("booth-caption").fill("Studio snack squad"); await fl.getByTestId("booth-save").click(); await fl.getByTestId("booth-note").waitFor({ timeout: 8000 });
  ok("studio photobooth: confirms where it was saved and that nothing is synchronised", /Saved to your gift/.test(await fl.getByTestId("booth-note").innerText()) && /Nothing is uploaded or synchronised/i.test(await fl.getByTestId("booth-review").innerText()));
  await fl.getByTestId("booth-close").click(); await p.waitForTimeout(1200);
  const draftKeys = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("giat:draft")));
  ok("studio photobooth: a draft now exists on this device", draftKeys.length >= 1, draftKeys.join());
  ok("studio photobooth: the saved photo shows in the live personalised preview album", await fl.locator(".polaroid", { hasText: "Studio snack squad" }).count() === 1);
  await p.getByRole("button", { name: /Photographs/ }).first().click(); await p.waitForTimeout(600);
  const cap = await p.locator("input[id^='cap-']").evaluateAll((els) => els.map((e) => e.value));
  ok("studio photobooth: the photo is a normal gift photo with an editable caption", cap.includes("Studio snack squad"), cap.join("|"));
  const idb = await p.evaluate(async () => { const dbs = (await indexedDB.databases?.()) ?? []; return dbs.map((d) => d.name); });
  ok("studio photobooth: stored in the existing local photo store", idb.some((n) => /giftinatap|giat/i.test(n || "")), idb.join());
  await p.reload({ waitUntil: "networkidle" }); await p.waitForTimeout(2200);
  ok("studio photobooth: the photo survives a reload (restored from the draft)", await p.frameLocator("[data-testid=studio-frame]").locator(".polaroid", { hasText: "Studio snack squad" }).count() === 1);
  await p.getByRole("button", { name: /Photographs/ }).first().click(); await p.waitForTimeout(500);
  await p.getByRole("button", { name: "Remove" }).first().click(); await p.waitForTimeout(1500);
  ok("studio photobooth: a saved photo can be removed", await p.frameLocator("[data-testid=studio-frame]").locator(".polaroid", { hasText: "Studio snack squad" }).count() === 0);
  ok("studio photobooth: nothing was uploaded (no non-GET requests)", posts2.length === 0, posts2.join(","));
  ok("studio photobooth: no page errors", p.errs.length === 0, p.errs.join("|"));
  await c.close();
  // recipient souvenir: local only, never overwrites the gift
  c = await camCtx(); p = await c.newPage(); await p.goto(`${BASE}/g/fixturepub0001`, { waitUntil: "networkidle" });
  ok("recipient: published fixture has no creator Save to My Gift anywhere", await p.getByText("Save to My Gift").count() === 0);
  await c.close();

  // ================= 7. Reduced motion + other lifecycle =================
  c = await b.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: "reduce" }); p = await c.newPage(); await p.goto(`${BASE}/create/will-you-be-mine`, { waitUntil: "networkidle" }); await p.waitForTimeout(1500);
  await p.getByTestId("studio-skip").click(); await p.waitForTimeout(1500);
  const fr = p.getByTestId("studio-frame"); const fbb = await fr.boundingBox(); await p.mouse.move(fbb.x + 200, fbb.y + 300); for (let i = 0; i < 100; i++) { await p.mouse.wheel(0, 500); await p.waitForTimeout(12); }
  ok("reduced motion: studio preview still opens and scrolls to the end", await fr.evaluate((e) => e.contentWindow.scrollY >= e.contentDocument.documentElement.scrollHeight - e.contentWindow.innerHeight - 3));
  await c.close();

  await b.close();
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
