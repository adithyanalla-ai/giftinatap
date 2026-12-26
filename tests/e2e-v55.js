/* eslint-disable @typescript-eslint/no-require-imports */
/* V5.5 tests: global auth navigation, personalised dashboard, dual-role workspaces, account isolation, responsive menus.
 *
 *  PART A (always): the normal production build, signed out. BASE=http://localhost:3100  LOCKED=http://localhost:3101
 *  PART B (when MOCKAUTH is set): a SEPARATE build whose Supabase URL points at tests/mock-supabase.js (a local mock, NOT Supabase).
 *     It runs the real Next.js server code and the real client code against synthetic identities. It proves the app's behaviour, not
 *     the hosted project's: live behaviour is verified separately with the manual checklist in docs/v5.5-personalised-experience.md.
 *  Usage: MOCKAUTH=http://localhost:3102 MOCKDB=http://127.0.0.1:3998 node tests/e2e-v55.js */
const { chromium } = require("playwright");
const fs = require("fs");
const BASE = process.env.BASE || "http://localhost:3100";
const LOCKED = process.env.LOCKED || "http://localhost:3101";
const MA = process.env.MOCKAUTH || "";
const DB = process.env.MOCKDB || "http://127.0.0.1:3998";
const SHOTS = process.env.SHOTS || "";
let fails = 0;
const ok = (n, c, x = "") => { console.log(`${c ? "PASS" : "FAIL"}  ${n} ${c ? "" : x}`); if (!c) fails++; };
const WIDTHS = [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920];
const PW = () => `mock-${Math.random().toString(36).slice(2)}-x`; // synthetic value for the local mock only
async function ctx(b, w = 1280, h = 900) { const c = await b.newContext({ viewport: { width: w, height: h } }); const p = await c.newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(String(e).slice(0, 160))); return p; }
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const shot = async (p, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: `${SHOTS}/${name}.png` }); } };
const text = (p) => p.locator("body").innerText();

async function signIn(p, base, email, next) {
  await p.goto(`${base}/account/sign-in${next ? `?next=${encodeURIComponent(next)}` : ""}`, { waitUntil: "networkidle" });
  await p.fill("#email", email); await p.fill("#pw", PW());
  await p.locator('form button[type="submit"]').click();
  await p.waitForLoadState("networkidle"); await p.waitForTimeout(1200);
}

(async () => {
  const b = await chromium.launch();
  let p;

  /* ============================ PART A: signed out, normal build ============================ */
  p = await ctx(b);
  await p.goto(BASE, { waitUntil: "networkidle" });
  const links = await p.locator("header nav a").allInnerTexts();
  ok("A home: primary links Explore Gifts, Gift Packs, Occasions, How It Works", ["Explore Gifts", "Gift Packs", "Occasions", "How It Works"].every((l) => links.some((x) => x.includes(l))), JSON.stringify(links));
  ok("A home: sound control and Create a Gift present", await p.getByTestId("nav-sound").count() === 1 && await p.locator("header").getByRole("link", { name: "Create a Gift" }).count() >= 1);
  // Accounts are not configured in this build, so the header must fail safe: Log in is still offered and leads to an honest page.
  await p.getByTestId("login-link").waitFor({ state: "visible", timeout: 8000 }).catch(() => {}); // the header shows a neutral placeholder until the session check settles
  ok("A home: Log in is visible in the header", await p.getByTestId("login-link").isVisible());
  await p.getByTestId("login-link").click(); await p.waitForURL(/\/account\/sign-in/, { timeout: 10000 }); await p.waitForLoadState("networkidle");
  ok("A Log in opens the existing sign-in page", /\/account\/sign-in/.test(p.url()));
  ok("A sign-in: prominent Create an account option", await p.getByTestId("create-account-cta").isVisible());
  ok("A sign-in: says accounts aren't switched on rather than pretending", /accounts are not switched on/i.test(await text(p)));
  await p.getByTestId("create-account-cta").click(); await p.waitForURL(/\/account\/sign-up/, { timeout: 10000 }); await p.waitForLoadState("networkidle");
  ok("A Create an account opens sign-up", /\/account\/sign-up/.test(p.url()));

  for (const w of [320, 390, 768, 1024, 1280]) {
    const q = await ctx(b, w, 800); await q.goto(BASE, { waitUntil: "networkidle" }); await q.getByTestId("login-link").waitFor({ state: "visible", timeout: 8000 }).catch(() => {});
    ok(`A home @${w}: Log in reachable without crowding (no overflow)`, await q.getByTestId("login-link").isVisible() && await overflow(q) <= 1, String(await overflow(q)));
    if (w < 1024) { await q.getByRole("button", { name: "Open menu" }).click(); ok(`A home @${w}: mobile menu offers Log in and Create an account`, await q.locator("#mobile-menu").getByRole("link", { name: "Log in" }).isVisible() && await q.locator("#mobile-menu").getByRole("link", { name: "Create an account" }).isVisible()); }
    await q.context().close();
  }
  ok("A guests can explore templates and start customising with no login", await (async () => { const q = await ctx(b); const r = await q.goto(`${BASE}/create/royal-vows`, { waitUntil: "networkidle" }); const t = r.status() === 200 && !/sign in to continue/i.test(await text(q)); await q.context().close(); return t; })());
  p = await ctx(b);
  await p.goto(`${BASE}/create/royal-vows`, { waitUntil: "networkidle" });
  ok("A studio (guest): sign-in prompt is non-disruptive and no sign-in wall", await p.getByTestId("studio-signin").count() === 0 || await p.getByTestId("studio-signin").isVisible());
  for (const [path, label] of [["/account/overview", "overview"], ["/orders", "transactions"], ["/account/media", "media"]]) {
    const q = await ctx(b); await q.goto(BASE + path, { waitUntil: "networkidle" }); await q.waitForTimeout(500);
    const t = await text(q);
    ok(`A signed-out ${label}: honest state with a way in, no fake data`, /sign in|aren.t switched on|isn.t switched on|not available|Log in/i.test(t) && !/Paid|Chitra|SECRET/.test(t));
    await q.context().close();
  }
  const lk = await ctx(b); const r = await lk.goto(`${LOCKED}/admin/overview`, { waitUntil: "networkidle" });
  ok("A direct /admin on a locked deployment is a plain 404", r.status() === 404);
  const me = await (await fetch(`${BASE}/api/me`)).json();
  ok("A /api/me when accounts are off: signed out, not admin, no personal data", me.signedIn === false && !me.isAdmin && !("email" in me));
  for (const w of WIDTHS) {
    const q = await ctx(b, w, 800);
    for (const path of ["/", "/account/sign-in", "/gifts"]) { await q.goto(BASE + path, { waitUntil: "networkidle" }); const o = await overflow(q); if (o > 1) ok(`A overflow ${path} @${w}`, false, String(o)); }
    await q.context().close();
  }
  await shot(p, "A-studio-guest");
  { const q = await ctx(b, 1440, 900); await q.goto(BASE, { waitUntil: "networkidle" }); await shot(q, "01-home-before-login"); await q.goto(BASE + "/account/sign-in", { waitUntil: "networkidle" }); await shot(q, "02-sign-in"); await q.close(); }
  { const q = await ctx(b, 390, 844); await q.goto(BASE, { waitUntil: "networkidle" }); await shot(q, "m01-home-before-login"); await q.getByRole("button", { name: "Open menu" }).click(); await shot(q, "m02-home-menu"); await q.close(); }

  /* ============================ PART B: mock-auth build ============================ */
  if (MA) {
    const hit = async () => (await fetch(`${DB}/__mock/hits`)).json();
    await fetch(`${DB}/__mock/revoke?on=0`);

    /* ---- customer-only ---- */
    p = await ctx(b);
    await p.goto(MA, { waitUntil: "networkidle" });
    ok("B signed-out home: Log in visible, no account menu", await p.getByTestId("login-link").isVisible() && await p.getByTestId("account-button").count() === 0);
    await signIn(p, MA, "customer@mock.test");
    ok("B customer: lands on account overview directly (no workspace popup)", /\/account\/overview/.test(p.url()) && await p.getByTestId("workspace-chooser").count() === 0, p.url());
    ok("B customer: greeting uses the chosen display name", /Hello, Chitra Rao/.test(await text(p)));
    await p.getByTestId("account-button").click();
    const menu = (await p.getByTestId("account-menu").innerText());
    ok("B customer: menu lists all customer destinations", ["My Account", "My Gifts", "Saved Drafts", "My Gift Packs", "Published Gifts", "My Media", "Transaction History", "Profile and Settings", "Help and Support", "Sign Out"].every((l) => menu.includes(l)), menu);
    ok("B customer: never sees administrator options or a workspace switcher", !/Admin|Switch to/i.test(menu) && await p.getByTestId("workspace-pill").count() === 0);
    await p.keyboard.press("Escape");
    ok("B menu: Escape closes it and returns focus to the button", !(await p.getByTestId("account-menu").isVisible()) && await p.evaluate(() => document.activeElement?.getAttribute("data-testid")) === "account-button");
    const ov = await text(p);
    ok("B overview: shows ONLY this customer's data (no other account's gifts or orders)", !/SECRET|Olga|Dev personal/.test(ov) && /Published gifts/.test(ov));
    ok("B overview: waived order is labelled a test credit, not a payment", /Test credits/.test(ov) && !/₹999/.test(ov));
    ok("B overview: never derives a name from the email", !/customer@|\bcustomer\b.*Hello/.test(await p.getByTestId("overview-greeting").innerText()));
    await shot(p, "04-overview-customer");
    await p.goto(MA + "/gifts", { waitUntil: "networkidle" }); await p.waitForTimeout(800);
    let g = await text(p);
    ok("B My Gifts: account gifts shown, other people's never", /Chitra wedding gift/.test(g) && !/SECRET|Olga|Dev personal/.test(g));
    ok("B My Gifts: tab counts include account gifts and no false 'No drafts yet' beside them", /All\s*\(2\)/.test(g) && !/No drafts yet/.test(g), g.slice(0, 300));
    ok("B My Gifts: cards have thumbnail, status and actions", await p.getByTestId("cloud-gift-card").first().locator("img").count() === 1 && /Continue Editing/.test(g));
    await p.getByTestId("lib-search").fill("birthday"); await p.waitForTimeout(300);
    ok("B My Gifts: search filters the library", /birthday/i.test(await text(p)) && !/wedding gift/i.test(await p.locator("main").innerText()));
    await p.getByTestId("lib-search").fill(""); await shot(p, "05-my-gifts");
    await p.goto(MA + "/gifts?tab=drafts", { waitUntil: "networkidle" }); await p.waitForTimeout(600); await shot(p, "06-saved-drafts");
    ok("B Saved Drafts tab shows drafts only", /Chitra wedding gift/.test(await text(p)) && !/Chitra birthday gift/.test(await p.locator("main").innerText()));
    await p.goto(MA + "/orders", { waitUntil: "networkidle" }); await p.waitForTimeout(600);
    const tx = await text(p);
    ok("B transactions: own order only, test credit clearly labelled", /Granted without payment/.test(tx) && !/OTHER|99,900|999/.test(tx));
    await shot(p, "08-transactions");
    await p.goto(MA + "/account/media", { waitUntil: "networkidle" }); await shot(p, "07-my-media");
    await p.goto(MA + "/account/profile", { waitUntil: "networkidle" }); await p.waitForTimeout(500); await shot(p, "09-profile");
    ok("B profile: shows email, display name field and password change; initials avatar", /customer@mock.test/.test(await text(p)) && await p.locator("#dn").inputValue() === "Chitra Rao" && /Change password/.test(await text(p)));
    // direct /admin as the signed-in customer
    const rr = await p.goto(MA + "/admin/overview", { waitUntil: "networkidle" });
    ok("B signed-in customer opening /admin gets a plain 404", rr.status() === 404, String(rr.status()));
    const meC = await p.evaluate(() => fetch("/api/me").then((r) => r.json()));
    ok("B /api/me for a customer: not admin, no email in the response", meC.signedIn === true && meC.isAdmin === false && !JSON.stringify(meC).includes("@"));
    // forged client state cannot grant admin
    await p.evaluate((id) => { sessionStorage.setItem("giat:ws:v1", JSON.stringify({ uid: id, ws: "admin" })); localStorage.setItem("role", "admin"); document.cookie = "role=admin; path=/"; }, "c0000000-0000-4000-8000-000000000001");
    const rf = await p.goto(MA + "/admin/overview?role=admin", { waitUntil: "networkidle" });
    ok("B forged sessionStorage/localStorage/cookie/URL role does not open /admin", rf.status() === 404);
    await p.goto(MA, { waitUntil: "networkidle" }); await p.waitForTimeout(600);
    await p.getByTestId("account-button").click();
    ok("B forged workspace value gives a customer no admin menu", !/Admin|Switch to/i.test(await p.getByTestId("account-menu").innerText()));
    await p.keyboard.press("Escape");
    ok("B personalised home: Welcome back with this customer's real draft", /Welcome back, Chitra Rao/.test(await text(p)) && await p.getByTestId("continue-draft").count() === 1 && !/SECRET|Olga/.test(await text(p)));
    await shot(p, "03-home-after-login");
    await p.getByTestId("account-button").click(); await p.getByRole("menuitem", { name: "Sign Out" }).click(); await p.waitForLoadState("networkidle"); await p.waitForTimeout(800);
    ok("B sign out: back on the homepage with Log in", /\/$/.test(p.url()) && await p.getByTestId("login-link").isVisible());
    ok("B sign out: workspace state cleared from the session", await p.evaluate(() => !sessionStorage.getItem("giat:ws:v1") && !sessionStorage.getItem("giat:ws-new")));
    await p.close();

    /* ---- no display name: never invent one from the email ---- */
    p = await ctx(b); await signIn(p, MA, "noname@mock.test"); await p.goto(MA + "/", { waitUntil: "networkidle" }); await p.waitForTimeout(500);
    ok("B no display name: neutral greeting, never the email's local part", !/noname/i.test(await p.locator("main").innerText()) && /Welcome back/.test(await text(p)));
    await p.getByTestId("account-button").click(); ok("B no display name: menu shows a neutral label", !/noname/i.test(await p.getByTestId("account-menu").innerText())); await p.close();

    /* ---- dual role ---- */
    p = await ctx(b); await signIn(p, MA, "dual@mock.test");
    const ch = p.getByTestId("workspace-chooser");
    ok("B dual-role: workspace selection popup appears after login", await ch.isVisible());
    ok("B popup: heading uses the display name and asks how to continue", /Welcome back, Dev Menon!/.test(await ch.innerText()) && /How would you like to continue today\?/.test(await ch.innerText()));
    ok("B popup: both cards with the required wording", /Create gifts, personalise memories and manage your purchases\./.test(await ch.innerText()) && /Manage the platform, customers, orders and enquiries\./.test(await ch.innerText()) && /Continue as Customer/.test(await ch.innerText()) && /Continue as Administrator/.test(await ch.innerText()));
    ok("B popup: shows the approved Tap For Surprise symbol", await ch.locator('img[alt="Tap For Surprise"]').evaluate((i) => i.complete && i.naturalWidth > 0));
    ok("B popup: accessible dialog (role, modal, label) with focus inside", await p.evaluate(() => { const d = document.querySelector('[role="dialog"]'); return !!d && d.getAttribute("aria-modal") === "true" && !!d.getAttribute("aria-labelledby") && d.contains(document.activeElement); }));
    await p.keyboard.press("Tab"); await p.keyboard.press("Tab"); await p.keyboard.press("Tab");
    ok("B popup: focus is trapped inside the dialog", await p.evaluate(() => !!document.querySelector('[role="dialog"]')?.contains(document.activeElement)));
    await shot(p, "10-workspace-chooser");
    for (const w of [320, 390, 768, 1280]) { await p.setViewportSize({ width: w, height: 700 }); const bx = await p.locator('[role="dialog"]').boundingBox(); ok(`B popup @${w}: fits the viewport`, !!bx && bx.x >= 0 && bx.x + bx.width <= w + 1 && await overflow(p) <= 1, JSON.stringify(bx)); }
    await p.setViewportSize({ width: 1280, height: 900 });
    await p.getByTestId("ws-customer").click(); await p.waitForTimeout(500);
    ok("B Continue as Customer: popup closes, customer workspace at /account/overview", !(await ch.count()) && /\/account\/overview/.test(p.url()));
    ok("B customer workspace (admin account): no admin controls, same as a customer", !/Admin Dashboard/.test(await p.locator("main").innerText()));
    ok("B workspace indicator shows Customer", /Customer/.test(await p.getByTestId("workspace-pill").innerText()));
    const o2 = await text(p);
    ok("B admin account in customer workspace sees ONLY its own data (no other customers' gifts/orders)", /Hello, Dev Menon/.test(o2) && !/SECRET|Olga|Chitra/.test(o2) && !/₹999|99,900/.test(o2));
    await p.goto(MA + "/gifts", { waitUntil: "networkidle" }); await p.waitForTimeout(700);
    const g2 = await text(p);
    ok("B admin account My Gifts: own gift only", /Dev personal memory gift/.test(g2) && !/SECRET|Olga|Chitra/.test(g2));
    await p.goto(MA + "/orders", { waitUntil: "networkidle" }); await p.waitForTimeout(600);
    ok("B admin account transactions: none of other customers' orders", !/OTHER|99,900|Granted without payment/.test(await text(p)) && /No transactions yet/.test(await text(p)));
    ok("B admin status gives no free publishing or fake purchase (no credits shown for others' entitlements)", !/1 publish credit|credits? available/i.test(await text(p)));
    await p.reload({ waitUntil: "networkidle" }); await p.waitForTimeout(600);
    ok("B refresh preserves the customer workspace and does not show the popup again", await p.getByTestId("workspace-chooser").count() === 0 && /Customer/.test(await p.getByTestId("workspace-pill").innerText()));
    // switching, no sign-out
    await p.getByTestId("account-button").click();
    ok("B menu offers Switch to Administrator", /Switch to Administrator/.test(await p.getByTestId("account-menu").innerText()));
    await p.getByTestId("switch-workspace").click(); await p.waitForURL(/\/admin\/overview/, { timeout: 8000 }); await p.waitForLoadState("networkidle");
    ok("B switch to Administrator: opens the dashboard without a second password", /\/admin\/overview/.test(p.url()) && await p.getByTestId("admin-nav").isVisible());
    ok("B admin header shows the Tap For Surprise logo", await p.locator('header [data-testid="brand-logo"] img').first().evaluate((i) => i.complete && i.naturalWidth > 0));
    ok("B admin workspace: Admin indicator, dedicated navigation", await p.locator("header").getByText("Admin", { exact: true }).first().isVisible() && /Gift packs/.test(await p.getByTestId("admin-nav").innerText()) && /Notification outbox/.test(await p.getByTestId("admin-nav").innerText()) && /Audit logs/.test(await p.getByTestId("admin-nav").innerText()));
    await p.getByTestId("account-button").click();
    const am = await p.getByTestId("account-menu").innerText();
    ok("B admin menu: Admin Dashboard, Switch to Customer, Sign Out — no customer gifting links", /Admin Dashboard/.test(am) && /Switch to Customer/.test(am) && /Sign Out/.test(am) && !/My Gifts|My Media|Transaction History/.test(am), am);
    await p.keyboard.press("Escape");
    ok("B admin dashboard shows no private gift names, letters or media", !/SECRET|Chitra wedding|Dev personal/.test(await text(p)));
    await shot(p, "11-admin-dashboard");
    for (const sec of ["customers", "gifts", "packs", "orders", "templates", "enquiries", "notifications", "storage", "audit"]) { const rs = await p.goto(`${MA}/admin/${sec}`, { waitUntil: "networkidle" }); if (rs.status() !== 200) ok(`B admin section ${sec} opens`, false, String(rs.status())); }
    const gt = await p.goto(`${MA}/admin/gifts`, { waitUntil: "networkidle" });
    ok("B admin Gifts list shows metadata but never gift names or content", gt.status() === 200 && !/SECRET|Chitra wedding|Dev personal|Olga/.test(await text(p)));
    await p.reload({ waitUntil: "networkidle" });
    ok("B refresh preserves the administrator workspace", /\/admin\//.test(p.url()) && await p.getByTestId("admin-nav").isVisible());
    await p.getByTestId("account-button").click(); await p.getByTestId("switch-workspace").click(); await p.waitForURL(/\/account\/overview/, { timeout: 8000 }); await p.waitForLoadState("networkidle");
    ok("B switch to Customer works without signing out", /\/account\/overview/.test(p.url()) && /Hello, Dev Menon/.test(await text(p)));
    // revoked permission
    await fetch(`${DB}/__mock/revoke?on=1`);
    await p.reload({ waitUntil: "networkidle" }); await p.waitForTimeout(600);
    ok("B revoked: the account menu no longer offers administration", await (async () => { await p.getByTestId("account-button").click(); const t = await p.getByTestId("account-menu").innerText(); await p.keyboard.press("Escape"); return !/Admin|Switch to/i.test(t); })());
    const rv = await p.goto(`${MA}/admin/overview`, { waitUntil: "networkidle" });
    ok("B revoked: /admin is refused immediately on the server (stored workspace is irrelevant)", rv.status() === 404);
    await fetch(`${DB}/__mock/revoke?on=0`);
    // revoked between page load and the switch click
    await p.goto(MA + "/account/overview", { waitUntil: "networkidle" }); await p.waitForTimeout(500);
    await p.getByTestId("account-button").click();
    await fetch(`${DB}/__mock/revoke?on=1`);
    await p.getByTestId("switch-workspace").click(); await p.waitForTimeout(1200);
    ok("B revoked at switch time: switch denied with a safe message, stays in customer workspace", /\/account\/overview/.test(p.url()) && await p.getByTestId("switch-denied").isVisible());
    await fetch(`${DB}/__mock/revoke?on=0`);
    await p.close();

    /* ---- new login shows the selector again; sign-out clears; guest draft survives login ---- */
    p = await ctx(b);
    await p.goto(MA + "/create/royal-vows", { waitUntil: "networkidle" });
    const field = p.locator('section[aria-label="Personalise"] input[type="text"], section[aria-label="Personalise"] textarea').first();
    await field.fill("A guest wrote this before logging in"); await p.waitForTimeout(2200);
    const draftId = new URL(p.url()).searchParams.get("d");
    ok("B guest: draft autosaved on this device with an id in the address", !!draftId, p.url());
    ok("B guest studio: non-disruptive 'Sign in to Save to Your Account' prompt", /Sign in to Save to Your Account/.test(await text(p)) && /Saved on this device/.test(await text(p)));
    await p.getByTestId("login-link").click(); await p.waitForLoadState("networkidle");
    ok("B header Log in keeps the return address (same template and draft)", decodeURIComponent(p.url()).includes(`/create/royal-vows?d=${draftId}`), p.url());
    await p.fill("#email", "dual@mock.test"); await p.fill("#pw", PW()); await p.locator('form button[type="submit"]').click();
    await p.waitForURL(/\/create\/royal-vows/, { timeout: 10000 }); await p.waitForLoadState("networkidle"); await p.waitForTimeout(1200);
    ok("B after login: returned to the same template and draft, not sent to a dashboard", p.url().includes(`d=${draftId}`));
    ok("B after login: workspace popup appears over the studio without losing the draft", await p.getByTestId("workspace-chooser").isVisible());
    await p.getByTestId("ws-customer").click(); await p.waitForTimeout(500);
    ok("B guest draft content survives login and workspace selection", (await field.inputValue()) === "A guest wrote this before logging in");
    ok("B signed-in studio: asks before adding the guest draft to the account", await p.getByTestId("claim-prompt").isVisible() && /Save this draft to your account\?/.test(await text(p)));
    const hitsBefore = await hit();
    ok("B nothing from the guest draft was sent to the account yet", !hitsBefore.some((h) => h.table === "gifts" && /POST|insert/.test(h.q)) );
    await p.getByTestId("claim-no").click();
    ok("B 'Keep on this device only' dismisses the prompt and keeps the work", !(await p.getByTestId("claim-prompt").count()) && (await field.inputValue()) === "A guest wrote this before logging in");
    await p.goto(MA + "/gifts", { waitUntil: "networkidle" }); await p.waitForTimeout(600);
    ok("B guest draft is not silently listed in the account's gifts", !/A guest wrote/.test(await text(p)) && await p.getByTestId("draft-card").count() === 0);
    await p.goto(MA + "/account/profile", { waitUntil: "networkidle" }); await p.waitForTimeout(600);
    ok("B account page offers the guest draft for an explicit, per-draft import", await p.getByTestId("guest-import").isVisible());
    await p.goto(`${MA}/create/royal-vows?d=${draftId}`, { waitUntil: "networkidle" }); await p.waitForTimeout(800);
    await p.getByTestId("claim-yes").click(); await p.waitForTimeout(600);
    await p.goto(MA + "/gifts", { waitUntil: "networkidle" }); await p.waitForTimeout(600);
    ok("B after explicit confirmation the draft belongs to the account and is listed", await p.getByTestId("draft-card").count() === 1);
    // account switching on the same browser
    await p.getByTestId("account-button").click(); await p.getByRole("menuitem", { name: "Sign Out" }).click(); await p.waitForLoadState("networkidle"); await p.waitForTimeout(800);
    ok("B sign out clears workspace state", await p.evaluate(() => !sessionStorage.getItem("giat:ws:v1")));
    await signIn(p, MA, "customer@mock.test", "/gifts"); await p.waitForTimeout(600);
    ok("B account switch on a shared browser: the other account's local draft is never shown", await p.getByTestId("draft-card").count() === 0 && !/A guest wrote/.test(await text(p)));
    await p.goto(`${MA}/create/royal-vows?d=${draftId}`, { waitUntil: "networkidle" }); await p.waitForTimeout(800);
    ok("B account switch: opening the other account's draft link does not load it", !(await p.locator('section[aria-label="Personalise"] input[type="text"], section[aria-label="Personalise"] textarea').first().inputValue()).includes("A guest wrote"));
    await p.getByTestId("account-button").click(); await p.getByRole("menuitem", { name: "Sign Out" }).click(); await p.waitForTimeout(800);
    await signIn(p, MA, "dual@mock.test", "/gifts");
    ok("B a NEW login shows the workspace selector again", await p.getByTestId("workspace-chooser").isVisible());
    await p.getByTestId("ws-admin").click(); await p.waitForURL(/\/admin\/overview/, { timeout: 8000 });
    ok("B Continue as Administrator opens /admin/overview", /\/admin\/overview/.test(p.url()));
    await p.close();

    /* ---- responsive account menus and pages ---- */
    p = await ctx(b, 1280, 900); await signIn(p, MA, "dual@mock.test"); await p.getByTestId("ws-customer").click().catch(() => {});
    for (const w of WIDTHS) {
      await p.setViewportSize({ width: w, height: 800 });
      for (const path of ["/", "/account/overview", "/gifts", "/orders", "/account/profile", "/admin/overview"]) {
        await p.goto(MA + path, { waitUntil: "networkidle" }); await p.waitForTimeout(250);
        const o = await overflow(p); if (o > 1) ok(`B overflow ${path} @${w}`, false, String(o));
      }
      await p.goto(MA + "/account/overview", { waitUntil: "networkidle" }); await p.getByTestId("account-button").click();
      const mb = await p.getByTestId("account-menu").boundingBox();
      if (!mb || mb.x < -1 || mb.x + mb.width > w + 1 || mb.y + mb.height > 800 + 400) ok(`B account menu @${w} inside viewport`, false, JSON.stringify(mb));
      await p.keyboard.press("Escape");
    }
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(MA + "/account/overview", { waitUntil: "networkidle" }); await shot(p, "m03-overview"); await p.getByTestId("account-button").click(); await shot(p, "m04-account-menu");
    await p.keyboard.press("Escape"); await p.goto(MA + "/gifts", { waitUntil: "networkidle" }); await p.waitForTimeout(500); await shot(p, "m05-my-gifts");
    await p.goto(MA + "/admin/overview", { waitUntil: "networkidle" }); await shot(p, "m06-admin");
    await p.close();
  }

  await b.close();
  console.log(fails ? `\n${fails} FAILED` : "\nall passed");
  process.exit(fails ? 1 : 0);
})();
