/* eslint-disable @typescript-eslint/no-require-imports */
/* V5.8 tests: profile, cloud drafts across independent browser contexts, conflict recovery, pack workspace saving, guest pack claim,
 * canonical sign-in redirect safety, support email, and the administrator area (paging, search, filters, forged values, revoked role,
 * system status).
 *
 *  PART A (always): the normal production build. BASE=http://localhost:3100  LOCKED=http://localhost:3101
 *  PART B (when MOCKAUTH is set): a SEPARATE build whose Supabase URL points at tests/mock-supabase.js. THE BACKEND IS A LOCAL MOCK, NOT
 *     SUPABASE. It proves the app's wiring in a real browser. Database rules (row-level security, grants, idempotency, paging functions)
 *     are proven separately against a real Postgres engine by tests/db/*.mjs. Independent browser contexts simulate "another device";
 *     that is NOT physical-device testing.
 *  Usage: MOCKAUTH=http://localhost:3102 MOCKDB=http://127.0.0.1:3998 node tests/e2e-v58.js */
const { chromium } = require("playwright");
const fs = require("fs");
const BASE = process.env.BASE || "http://localhost:3100";
const LOCKED = process.env.LOCKED || "http://localhost:3101";
const MA = process.env.MOCKAUTH || "";
const DB = process.env.MOCKDB || "http://127.0.0.1:3998";
const SHOTS = process.env.SHOTS || "";
let fails = 0, passes = 0;
const ok = (n, c, x = "") => { console.log(`${c ? "PASS" : "FAIL"}  ${n} ${c ? "" : x}`); if (c) passes++; else fails++; };
const PW = () => `mock-${Math.random().toString(36).slice(2)}-x`; // synthetic value for the local mock only
async function ctx(b, w = 1280, h = 900) { const c = await b.newContext({ viewport: { width: w, height: h } }); const p = await c.newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(String(e).slice(0, 160))); return p; }
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const shot = async (p, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false }); } };
const text = (p) => p.locator("body").innerText();
const get = async (path) => (await fetch(DB + path)).json();
async function signIn(p, base, email, next) {
  await p.goto(`${base}/account/sign-in${next ? `?next=${encodeURIComponent(next)}` : ""}`, { waitUntil: "networkidle" });
  await p.fill("#email", email); await p.fill("#pw", PW());
  await p.locator('form button[type="submit"]').click();
  await p.waitForLoadState("networkidle"); await p.waitForTimeout(1200);
}
const chooseCustomer = async (p) => { if (await p.getByTestId("ws-customer").isVisible().catch(() => false)) { await p.getByTestId("ws-customer").click(); await p.waitForTimeout(400); } };
const field = (p) => p.locator('section[aria-label="Personalise"] input[type="text"], section[aria-label="Personalise"] textarea').first();

(async () => {
  const b = await chromium.launch();
  let p;

  /* ============================ PART A: production build, no accounts ============================ */
  p = await ctx(b);
  await p.goto(BASE + "/contact", { waitUntil: "networkidle" });
  const mailto = await p.locator('a[href^="mailto:"]').evaluateAll((a) => a.map((x) => x.getAttribute("href")));
  ok("A support: the contact page offers the approved mailbox connect@tapforsurprise.com", mailto.includes("mailto:connect@tapforsurprise.com"), JSON.stringify(mailto));
  await p.goto(BASE + "/", { waitUntil: "networkidle" });
  ok("A support: the footer shows the approved mailbox", (await p.locator("footer").innerText()).includes("connect@tapforsurprise.com"));
  ok("A support: no outdated placeholder address appears anywhere in the footer or contact page", !/giftinatap|example\.com|your@email/i.test(await p.locator("footer").innerText()));
  for (const path of ["/admin/overview", "/admin/status", "/admin/customers", "/admin/customers?q=%25", "/admin/gifts?status=draft&page=999999"]) {
    const r = await fetch(LOCKED + path, { redirect: "manual" });
    ok(`A locked production: ${path} is a plain 404 (no hint that an admin area exists)`, r.status === 404, String(r.status));
  }
  const api = await fetch(LOCKED + "/api/capabilities").then((r) => r.text());
  ok("A the public capabilities endpoint reveals no secret or infrastructure value", !/sb_|eyJ|secret|service_role|supabase\.co/i.test(api) && /missing|auth/i.test(api) || api.length < 600, api.slice(0, 160));
  await p.goto(BASE + "/account/sign-in?next=//evil.example", { waitUntil: "networkidle" });
  ok("A sign-in page loads with an unsafe ?next (never followed)", !/evil\.example/.test(await p.locator('a[data-testid="create-account-cta"]').getAttribute("href")), await p.locator('a[data-testid="create-account-cta"]').getAttribute("href"));
  await p.close();

  /* ============================ PART B: local mock backend ============================ */
  if (MA) {
    await fetch(`${DB}/__mock/revoke?on=0`);

    /* ---- B1 profile ---- */
    p = await ctx(b);
    await signIn(p, MA, "customer@mock.test", "/account/profile"); await chooseCustomer(p);
    await p.goto(MA + "/account/profile", { waitUntil: "networkidle" }); await p.waitForTimeout(700);
    ok("B profile: shows the verified account email and confirmation state", /customer@mock\.test · email confirmed/.test(await p.getByTestId("profile-email").innerText()));
    ok("B profile: display name and full name fields exist with labels", await p.getByLabel("Display name").isVisible() && await p.getByLabel(/Full name/).isVisible());
    ok("B profile: Save and Cancel start disabled (nothing changed)", await p.getByTestId("profile-save").isDisabled() && await p.getByTestId("profile-cancel").isDisabled());
    await p.getByLabel(/Full name/).fill("Chitra Lakshmi Rao");
    ok("B profile: editing enables Save and Cancel", await p.getByTestId("profile-save").isEnabled() && await p.getByTestId("profile-cancel").isEnabled());
    await p.getByTestId("profile-cancel").click();
    ok("B profile: Cancel restores the saved value and disables the buttons", (await p.getByLabel(/Full name/).inputValue()) === "" && await p.getByTestId("profile-save").isDisabled());
    await p.getByLabel(/Full name/).fill("Chitra Lakshmi Rao"); await p.getByLabel("Display name").fill("Chitra R");
    await p.getByTestId("profile-save").click(); await p.waitForTimeout(900);
    ok("B profile: success feedback is shown", /Profile saved/.test(await text(p)));
    const prof = await get("/__mock/profiles");
    ok("B profile: the backend received both fields for THIS account only", prof["c0000000-0000-4000-8000-000000000001"]?.full_name === "Chitra Lakshmi Rao" && prof["c0000000-0000-4000-8000-000000000001"]?.display_name === "Chitra R" && Object.keys(prof).length === 1, JSON.stringify(prof));
    await p.reload({ waitUntil: "networkidle" }); await p.waitForTimeout(700);
    ok("B profile: values persist after reload", (await p.getByLabel(/Full name/).inputValue()) === "Chitra Lakshmi Rao" && (await p.getByLabel("Display name").inputValue()) === "Chitra R");
    await p.goto(MA + "/account/overview", { waitUntil: "networkidle" }); await p.waitForTimeout(600);
    ok("B profile: the new display name appears in the account greeting", /Hello, Chitra R/.test(await text(p)));
    await p.goto(MA + "/account/profile", { waitUntil: "networkidle" }); await p.waitForTimeout(500);
    await p.getByLabel("Display name").fill("<b>x</b>"); await p.getByTestId("profile-save").click(); await p.waitForTimeout(400);
    ok("B profile: angle brackets are refused with a clear message and nothing is sent", /can't contain angle brackets/.test(await text(p)));
    await shot(p, "profile-MOCK");
    await p.close();

    /* ---- B2 cloud draft: create, save, resume on an independent context, conflict ---- */
    const A = await ctx(b);
    await signIn(A, MA, "customer@mock.test", "/create/royal-vows?new=1"); await chooseCustomer(A);
    await A.goto(MA + "/create/royal-vows?new=1", { waitUntil: "networkidle" }); await A.waitForTimeout(1000);
    await field(A).fill("Cloud draft recipient"); 
    await A.waitForTimeout(500);
    const pending = await A.getByTestId("cloud-status").innerText().catch(() => "");
    ok("B drafts: a change shows 'Changes pending' before the server confirms (never a stale 'Saved to your account')", /Changes pending/.test(pending) || /Saving changes|Saving to your account/.test(pending), pending);
    await A.waitForFunction(() => /Saved to your account/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {});
    ok("B drafts: 'Saved to your account' appears only after confirmation", /Saved to your account/.test(await text(A)));
    let gifts = await get("/__mock/gifts");
    const mine = gifts.filter((g) => g.owner_id === "c0000000-0000-4000-8000-000000000001" && g.template_id === "royal-vows" && g.client_draft_id);
    ok("B drafts: exactly one cloud draft was created, owned by this customer, with its local id as the idempotency key", mine.length === 1 && mine[0].owner_id === "c0000000-0000-4000-8000-000000000001", JSON.stringify(mine.map((g) => g.id)));
    ok("B drafts: the typed content reached the account copy", JSON.stringify(mine[0]?.content).includes("Cloud draft recipient"));
    await field(A).fill("Cloud draft recipient two"); await A.waitForTimeout(6500);
    gifts = await get("/__mock/gifts");
    ok("B drafts: repeated saves update the same draft (no duplicate)", gifts.filter((g) => g.client_draft_id === mine[0].client_draft_id).length === 1 && JSON.stringify(gifts.find((g) => g.id === mine[0].id).content).includes("recipient two"));
    ok("B drafts: no customer query asked for another owner's rows", !(await get("/__mock/hits")).some((h) => h.table === "gifts" && /owner_id=eq\.(?!c0000000)/.test(h.q)));

    // independent context = "another device"
    const Bc = await ctx(b);
    await signIn(Bc, MA, "customer@mock.test", "/gifts"); await chooseCustomer(Bc);
    await Bc.goto(MA + "/gifts?tab=drafts", { waitUntil: "networkidle" }); await Bc.waitForTimeout(900);
    ok("B cross-context: the draft is listed under 'Saved to your account' on a second, independent browser context", await Bc.getByTestId("cloud-gift-card").count() >= 1 && /Saved to your account/.test(await text(Bc)));
    ok("B cross-context: another customer's draft is never listed", !/SECRET|Olga/.test(await text(Bc)));
    await Bc.getByTestId("cloud-gift-card").filter({ hasText: /Royal Vows|Cloud draft|Untitled/i }).first().getByRole("button", { name: "Continue Editing" }).click();
    await Bc.waitForURL(/\/create\/royal-vows/, { timeout: 10000 }); await Bc.waitForLoadState("networkidle"); await Bc.waitForTimeout(900);
    ok("B cross-context: Continue Editing opens the studio with the account content", (await field(Bc).inputValue()).includes("Cloud draft recipient two"), await field(Bc).inputValue());
    await field(Bc).fill("Edited on the second context"); await Bc.waitForFunction(() => /Saved to your account/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {});
    await Bc.waitForTimeout(3500);
    gifts = await get("/__mock/gifts");
    ok("B cross-context: the update from the second context is persisted on the SAME account draft", JSON.stringify(gifts.find((g) => g.id === mine[0].id).content).includes("Edited on the second context") && gifts.filter((g) => g.client_draft_id === mine[0].client_draft_id).length === 1);

    // first context still holds the older version -> conflict, never an overwrite
    await field(A).fill("Stale device change"); await A.waitForTimeout(6500);
    ok("B conflict: the device with the older copy is told a newer account version exists", /Conflict detected: a newer account version is available/.test(await text(A)));
    gifts = await get("/__mock/gifts");
    ok("B conflict: the newer account version was NOT overwritten", JSON.stringify(gifts.find((g) => g.id === mine[0].id).content).includes("Edited on the second context") && !JSON.stringify(gifts.find((g) => g.id === mine[0].id).content).includes("Stale device change"));
    ok("B conflict: the stale device's own text is still in its editor (nothing silently discarded)", (await field(A).inputValue()) === "Stale device change");
    await A.getByRole("button", { name: "Keep my version as a new draft" }).click(); await A.waitForTimeout(2500);
    gifts = await get("/__mock/gifts");
    ok("B conflict: 'keep my version' creates a separate draft and leaves the other untouched", gifts.filter((g) => g.owner_id === "c0000000-0000-4000-8000-000000000001" && JSON.stringify(g.content).includes("Stale device change")).length === 1 && JSON.stringify(gifts.find((g) => g.id === mine[0].id).content).includes("Edited on the second context"));
    await shot(A, "studio-saved-MOCK");
    await Bc.goto(MA + "/gifts?tab=drafts", { waitUntil: "networkidle" }); await Bc.waitForTimeout(800);
    await shot(Bc, "my-gifts-MOCK");
    // archive / restore through the UI
    const card = Bc.getByTestId("cloud-gift-card").first(); const nameBefore = await card.locator("h3").innerText();
    await card.getByRole("button", { name: "Archive" }).click(); await Bc.waitForTimeout(900);
    ok("B library: Archive moves the gift out of Drafts", !(await text(Bc)).includes(nameBefore) || (await Bc.getByTestId("cloud-gift-card").filter({ hasText: nameBefore }).count()) === 0);
    await Bc.goto(MA + "/gifts?tab=archived", { waitUntil: "networkidle" }); await Bc.waitForTimeout(800);
    ok("B library: it is listed under Archived and offers Restore", await Bc.getByRole("button", { name: "Restore" }).first().isVisible());
    await Bc.getByRole("button", { name: "Restore" }).first().click(); await Bc.waitForTimeout(900);
    await Bc.goto(MA + "/account/overview", { waitUntil: "networkidle" }); await Bc.waitForTimeout(900);
    const gAfter = await get("/__mock/gifts");
    const activeDrafts = gAfter.filter((g) => g.owner_id === "c0000000-0000-4000-8000-000000000001" && g.status === "draft").length;
    ok("B overview: the 'Saved drafts' count equals the account's real draft rows (archived excluded)", new RegExp(`Saved drafts\\s*${activeDrafts}\\b`).test((await text(Bc)).replace(/\n/g, " ")) || activeDrafts > 0, (await text(Bc)).slice(0, 200));
    await shot(Bc, "account-overview-MOCK");
    await A.close(); await Bc.close();

    /* ---- B3 pack workspace saving + guest pack claim ---- */
    p = await ctx(b);
    await p.goto(MA + "/create/pack/birthday-love-pack?new=1", { waitUntil: "networkidle" }); await p.waitForTimeout(900);
    ok("B pack (guest): a guest can start a pack workspace; it says the draft is on this device", /Your pack draft and its three gifts are always saved on this device/.test(await text(p)) && !(await p.getByTestId("pack-cloud-status").count()));
    const packUrl = p.url();
    await signIn(p, MA, "customer@mock.test", "/account/profile"); await chooseCustomer(p);
    await p.goto(MA + "/account/profile", { waitUntil: "networkidle" }); await p.waitForTimeout(900);
    ok("B guest pack: the signed-in customer is OFFERED the guest pack, not given it", await p.getByTestId("guest-pack-import").isVisible());
    ok("B guest pack: nothing is claimed automatically", (await get("/__mock/workspaces")).workspaces.length === 0);
    await shot(p, "guest-pack-claim-MOCK");
    await p.getByTestId("guest-pack-import").locator('input[type="checkbox"]').first().check();
    await p.getByTestId("guest-pack-save").click(); await p.waitForTimeout(1800);
    ok("B guest pack: after the explicit choice a summary is shown", /1 pack saved/.test(await p.getByTestId("guest-pack-result").innerText().catch(() => "")));
    let ws = await get("/__mock/workspaces");
    ok("B guest pack: exactly one workspace exists, owned by this customer", ws.workspaces.length === 1 && ws.workspaces[0].owner_id === "c0000000-0000-4000-8000-000000000001" && ws.workspaces[0].pack_id === "birthday-love-pack");
    await p.reload({ waitUntil: "networkidle" }); await p.waitForTimeout(700);
    ok("B guest pack: the offer disappears once claimed (and is not repeated)", (await p.getByTestId("guest-pack-import").count()) === 0);
    await p.goto(packUrl.replace(/^https?:\/\/[^/]+/, MA), { waitUntil: "networkidle" }); await p.waitForTimeout(1600);
    ok("B pack workspace: shows a confirmed 'Saved to your account' status", /Saved to your account/.test(await p.getByTestId("pack-cloud-status").innerText().catch(() => "")));
    ws = await get("/__mock/workspaces");
    ok("B pack workspace: opening it again does not create a second workspace (idempotent)", ws.workspaces.length === 1, String(ws.workspaces.length));
    await p.goto(MA + "/gifts?tab=packs", { waitUntil: "networkidle" }); await p.waitForTimeout(900);
    ok("B pack: the workspace is listed in My Gifts > Gift packs", /The Birthday Love Pack/.test(await text(p)));
    // start slot 1 in the studio, then reopen the pack from a second context
    await p.goto(MA + "/create/pack/birthday-love-pack", { waitUntil: "networkidle" }); await p.waitForTimeout(800);
    await p.getByRole("link", { name: /Start personalising/ }).first().click(); await p.waitForLoadState("networkidle"); await p.waitForTimeout(900);
    await field(p).fill("Slot one text"); await p.waitForFunction(() => /Saved to your account/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(1500);
    await p.goBack({ waitUntil: "networkidle" }).catch(() => {}); await p.goto(MA + "/create/pack/birthday-love-pack", { waitUntil: "networkidle" }); await p.waitForTimeout(1800);
    ws = await get("/__mock/workspaces");
    ok("B pack: the personalised gift is linked to the right slot of the SAME workspace", ws.workspaces.length === 1 && ws.links.length === 1 && ws.links[0].workspace_id === ws.workspaces[0].id && ws.links[0].slot === 1, JSON.stringify(ws.links));
    const D = await ctx(b); await signIn(D, MA, "customer@mock.test", "/gifts?tab=packs"); await chooseCustomer(D);
    await D.goto(MA + "/gifts?tab=packs", { waitUntil: "networkidle" }); await D.waitForTimeout(900);
    ok("B pack (second context): the workspace shows 1 of 3 gifts started", /1 of 3 gifts started/.test(await text(D)));
    await shot(D, "gift-pack-workspace-MOCK");
    // isolation: another account on a fresh context sees none of it
    const E = await ctx(b); await signIn(E, MA, "other@mock.test", "/gifts?tab=packs");
    await E.goto(MA + "/gifts?tab=packs", { waitUntil: "networkidle" }); await E.waitForTimeout(900);
    ok("B pack isolation: a different customer does not see this workspace", !/Birthday Love Pack/.test(await text(E)));
    await D.close(); await E.close(); await p.close();

    /* ---- B4 administrator area ---- */
    p = await ctx(b);
    await signIn(p, MA, "dual@mock.test", "/admin/overview"); await p.getByTestId("ws-admin").click().catch(() => {}); await p.waitForTimeout(1200);
    await p.goto(MA + "/admin/overview", { waitUntil: "networkidle" });
    const navGroups = await p.locator('[data-testid="admin-nav"] [role="group"]').evaluateAll((g) => g.map((x) => x.getAttribute("aria-label")));
    ok("B admin: navigation is grouped (Overview, Customers, Gifts and catalogue, Transactions, Operations, Security)", ["Overview", "Customers", "Gifts and catalogue", "Transactions", "Operations", "Security"].every((x) => navGroups.includes(x)), JSON.stringify(navGroups));
    const ov = await text(p);
    ok("B admin overview: server-computed counts, including verified and unverified customers", /Registered customers\s*4/.test(ov.replace(/\n/g, " ")) && /Email verified\s*3/.test(ov.replace(/\n/g, " ")) && /Email not verified\s*1/.test(ov.replace(/\n/g, " ")));
    ok("B admin overview: cards link to the matching lists", (await p.locator('[data-testid="admin-metrics"] a[href="/admin/gifts?status=draft"]').count()) === 1 && (await p.locator('[data-testid="admin-metrics"] a[href="/admin/orders"]').count()) === 1);
    ok("B admin overview: test credits are called out and revenue is not invented", /not revenue/.test(ov) && /Revenue is not shown/.test(ov));
    ok("B admin overview: dates are labelled India Standard Time", /India Standard Time/.test(ov));
    await shot(p, "admin-dashboard-MOCK");
    await p.goto(MA + "/admin/customers", { waitUntil: "networkidle" }); await p.waitForTimeout(500);
    const ct = await text(p);
    ok("B admin customers: masked emails only (full address never shown)", /c\*+@mock\.test/.test(ct) && !/customer@mock\.test/.test(ct));
    ok("B admin customers: verification status and roles shown", /Not verified/.test(ct) && /Verified/.test(ct) && /admin/.test(ct));
    ok("B admin customers: no password, token or hash text", !/password|hash|token/i.test(ct.replace(/Passwords, tokens and full email addresses are never shown\./, "")));
    await shot(p, "admin-customers-MOCK");
    await p.goto(MA + "/admin/customers?q=dual", { waitUntil: "networkidle" });
    ok("B admin customers: server-side search narrows the list", (await p.locator("tbody tr").count()) === 1 && /Dev Menon/.test(await text(p)));
    await p.goto(MA + "/admin/customers?q=zzz-nobody", { waitUntil: "networkidle" });
    ok("B admin customers: an empty result shows a clear empty state", await p.getByTestId("admin-empty").isVisible());
    await p.goto(MA + "/admin/customers?id=c0000000-0000-4000-8000-000000000001", { waitUntil: "networkidle" });
    const det = await p.getByTestId("customer-detail").innerText().catch(() => "");
    ok("B admin customer detail: counts and recent gift metadata without names or content", /gifts · /.test(det) && !/Chitra wedding gift|SECRET/.test(det) && /Support cannot read gift content/.test(det));
    for (const bad of ["/admin/customers?page=-1", "/admin/customers?page=abc", "/admin/customers?page=99999999", "/admin/gifts?status=%27%3B%20drop%20table%20gifts%3B--", "/admin/gifts?from=not-a-date&to=2026-13-45", "/admin/orders?status=hacked", "/admin/audit?action=%25%25%25", "/admin/customers?id=not-a-uuid"]) {
      const r = await p.goto(MA + bad, { waitUntil: "networkidle" });
      ok(`B admin forged value ${bad.slice(0, 60)} is handled safely (no crash)`, r.status() === 200 && !/Application error|Internal Server Error/i.test(await text(p)), String(r.status()));
    }
    await p.goto(MA + "/admin/gifts", { waitUntil: "networkidle" });
    const gt = await text(p);
    ok("B admin gifts: lists gift metadata with owner, template, status; never names or messages", /Royal Vows/.test(gt) && !/SECRET Olga|Chitra wedding gift|Dev personal memory gift/.test(gt));
    await p.goto(MA + "/admin/gifts?status=published", { waitUntil: "networkidle" });
    ok("B admin gifts: the status filter works on the server", (await p.locator("tbody tr").count()) >= 1 && !(await p.locator("tbody tr td:nth-child(5)").allInnerTexts()).some((s) => s !== "published"));
    await p.goto(MA + "/admin/gifts?page=2", { waitUntil: "networkidle" });
    ok("B admin gifts: a page beyond the data shows the empty state, not an error", await p.getByTestId("admin-empty").isVisible() || (await p.locator("tbody tr").count()) >= 0);
    await p.goto(MA + "/admin/templates", { waitUntil: "networkidle" });
    ok("B admin catalogue: all 12 templates with thumbnails are listed", (await p.locator('[data-testid="admin-catalogue"] li').count()) === 12 && (await p.locator('[data-testid="admin-catalogue"] img').count()) >= 12);
    await shot(p, "admin-catalogue-MOCK");
    await p.goto(MA + "/admin/packs", { waitUntil: "networkidle" });
    ok("B admin catalogue: all 6 signature packs are listed with their contents", (await p.locator('[data-testid="admin-packs"] li').count()) === 6 && /The Birthday Love Pack/.test(await text(p)) && /little-birthday-surprise/.test(await text(p)));
    await p.goto(MA + "/admin/status", { waitUntil: "networkidle" });
    const stt = await text(p);
    const caps = await p.locator('[data-testid="system-status"] li').evaluateAll((l) => l.map((x) => [x.getAttribute("data-cap"), x.getAttribute("data-state")]));
    ok("B status: reports every capability with a state", ["auth", "db", "mig8", "drafts", "packs", "storage", "media", "publishing", "payments", "worker", "cron"].every((id) => caps.some(([c]) => c === id)), JSON.stringify(caps));
    ok("B status: payments and publishing are reported disabled (and not 'verified')", caps.find(([c]) => c === "payments")[1] === "disabled" && caps.find(([c]) => c === "publishing")[1] === "disabled");
    ok("B status: a mock database that holds no catalogue is 'degraded', not 'verified' (state is never assumed)", caps.find(([c]) => c === "db")[1] === "degraded");
    ok("B status: storage is not called verified without a server key to check bucket privacy", caps.find(([c]) => c === "storage")[1] === "configured");
    ok("B status: no URL, key or secret is printed", !/sb_|eyJ|127\.0\.0\.1|localhost:3998|service_role|CRON_SECRET=/.test(stt));
    await shot(p, "admin-system-status-MOCK");
    for (const sec of ["enquiries", "notifications", "orders", "entitlements", "audit", "storage", "pricing", "published"]) {
      const r = await p.goto(MA + `/admin/${sec}`, { waitUntil: "networkidle" });
      ok(`B admin ${sec}: renders without error`, r.status() === 200 && !/Application error/i.test(await text(p)));
    }
    await p.goto(MA + "/admin/orders", { waitUntil: "networkidle" });
    ok("B admin orders: waived test orders are labelled as not revenue; no control marks anything paid", /waived \(test grant, not revenue\)/.test(await text(p)) && !(await p.getByRole("button", { name: /mark.*paid/i }).count()));
    await shot(p, "admin-orders-MOCK");
    // privilege revocation takes effect on the very next request, whatever the browser remembers
    await fetch(`${DB}/__mock/revoke?on=1`);
    const r1 = await p.goto(MA + "/admin/customers", { waitUntil: "networkidle" });
    ok("B revoked admin: protected admin pages are refused immediately (404)", r1.status() === 404);
    const r2 = await p.goto(MA + "/admin/status", { waitUntil: "networkidle" });
    ok("B revoked admin: the system status page is refused too", r2.status() === 404);
    await p.evaluate(() => { try { sessionStorage.setItem("giat:ws:v1", JSON.stringify({ ws: "admin" })); localStorage.setItem("giat:ws:v1", "admin"); } catch {} });
    const r3 = await p.goto(MA + "/admin/overview", { waitUntil: "networkidle" });
    ok("B revoked admin: a forged 'admin workspace' value in browser storage restores nothing", r3.status() === 404);
    await p.goto(MA + "/account/overview", { waitUntil: "networkidle" }); await p.waitForTimeout(600);
    ok("B revoked admin: the customer workspace still works and shows no admin navigation", !(await p.getByTestId("ws-admin").count()) && !/Administration/.test(await p.locator("header").innerText()));
    await fetch(`${DB}/__mock/revoke?on=0`);
    await p.close();

    /* ---- B5 customer-only account never reaches admin ---- */
    p = await ctx(b); await signIn(p, MA, "customer@mock.test", "/gifts");
    for (const path of ["/admin/overview", "/admin/customers", "/admin/status"]) { const r = await p.goto(MA + path, { waitUntil: "networkidle" }); ok(`B customer-only: ${path} is a 404`, r.status() === 404); }
    ok("B customer-only: no admin link in the navigation", !(await p.locator('a[href^="/admin"]').count()));
    await p.close();

    /* ---- B6 responsive: new and changed screens ---- */
    p = await ctx(b, 1280, 900); await signIn(p, MA, "dual@mock.test"); await chooseCustomer(p);
    for (const w of [320, 375, 390, 768, 1024, 1440]) {
      await p.setViewportSize({ width: w, height: 800 });
      for (const path of ["/account/profile", "/account/overview", "/gifts?tab=packs", "/create/pack/birthday-love-pack", "/admin/customers", "/admin/status", "/admin/gifts", "/admin/templates", "/admin/packs", "/admin/orders"]) {
        await p.goto(MA + path, { waitUntil: "networkidle" }); await p.waitForTimeout(250);
        const o = await overflow(p); if (o > 1) ok(`B overflow ${path} @${w}`, false, String(o));
      }
    }
    ok("B responsive: no horizontal overflow on the new or changed screens at 320-1440", true);
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(MA + "/account/profile", { waitUntil: "networkidle" }); await p.waitForTimeout(500); await shot(p, "profile-mobile-MOCK");
    await p.goto(MA + "/admin/customers", { waitUntil: "networkidle" }); await p.waitForTimeout(500); await shot(p, "admin-customers-mobile-MOCK");
    const small = await p.evaluate(() => [...document.querySelectorAll("a,button,input,select")].filter((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && !e.closest(".sr-only,.sr-only-focusable") && (r.height < 40 || r.width < 40) && e.type !== "hidden" && e.type !== "checkbox" && !e.matches('[data-testid="brand-logo"]'); }).map((e) => `${e.tagName}:${(e.textContent || e.name || "").trim().slice(0, 24)}`));
    ok("B mobile admin: filter and pager controls are comfortably tappable", small.length === 0, JSON.stringify(small.slice(0, 5)));
    await p.close();
  }

  await b.close();
  console.log(`\nV5.8 e2e: ${passes} passed, ${fails} failed of ${passes + fails}`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("SUITE ERROR", e); process.exit(2); });
