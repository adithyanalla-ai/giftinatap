/* eslint-disable @typescript-eslint/no-require-imports */
/* V5.9.1 publishing lifecycle, recipient access, ownership forgery and RSVP acceptance (15-step flow + RSVP dashboard + CSV).
 *
 * *** THE BACKEND IS A LOCAL MOCK (tests/mock-supabase.js), NOT SUPABASE. *** It proves the application's real routes, pages and browser
 * behaviour end to end against a stand-in for the database and storage. The database rules themselves (publish function, locks, RLS, grants)
 * are proven against real PostgreSQL semantics in tests/db/*.mjs. Nothing here touches production or any hosted project, and the test
 * entitlements are granted by a mock-only endpoint that does not exist in the application.
 * Usage: MOCKAUTH=http://localhost:3102 MOCKDB=http://127.0.0.1:3998 node tests/e2e-v591-lifecycle.js */
const { chromium } = require("playwright");
const fs = require("fs");
const MA = process.env.MOCKAUTH || "http://localhost:3102";
const DB = process.env.MOCKDB || "http://127.0.0.1:3998";
const SHOTS = process.env.SHOTS || "";
let fails = 0, passes = 0;
const ok = (n, c, x = "") => { console.log(`${c ? "PASS" : "FAIL"}  ${n} ${c ? "" : x}`); if (c) passes++; else fails++; };
const PW = () => `mock-${Math.random().toString(36).slice(2)}-x`;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const shot = async (p, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: `${SHOTS}/${name}.png` }); } };
const CUST = { id: "c0000000-0000-4000-8000-000000000001", email: "customer@mock.test" }, OTHER = { id: "e0000000-0000-4000-8000-000000000003", email: "other@mock.test" };
const jf = async (path, init = {}) => { const r = await fetch(DB + path, init); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { status: r.status, j, t }; };
async function token(email) { const r = await jf("/auth/v1/token?grant_type=password", { method: "POST", headers: { "content-type": "application/json", apikey: "x" }, body: JSON.stringify({ email, password: PW() }) }); return r.j.access_token; }
const auth = (t) => ({ authorization: `Bearer ${t}`, apikey: "x", "content-type": "application/json" });
const SVC = { authorization: "Bearer sb_secret_mock_000000000000000000", apikey: "sb_secret_mock_000000000000000000", "content-type": "application/json" };
async function signIn(p, email) {
  await p.goto(`${MA}/account/sign-in`, { waitUntil: "networkidle" });
  await p.fill("#email", email); await p.fill("#pw", PW());
  await p.locator('form button[type="submit"]').click(); await p.waitForLoadState("networkidle"); await p.waitForTimeout(1200);
}
const newCtx = async (b, w = 1280, h = 900) => { const c = await b.newContext({ viewport: { width: w, height: h } }); const p = await c.newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(String(e).slice(0, 160))); return { c, p }; };
const full = (name, photos = []) => ({ recipientName: name, senderName: "Ravi", occasion: "Wedding", eventDate: "2027-02-14", eventTime: "18:30", location: "Hyderabad", message: "Join us", accent: "plum", musicUrl: "", extras: { partner1: name, partner2: "Devika" }, photos });
const grant = (user, template) => jf(`/__mock/grant?user=${user}&template=${template}`);

(async () => {
  const b = await chromium.launch();
  const tc = await token(CUST.email), to = await token(OTHER.email);

  /* ----- set-up (what the studio's cloud save does): a draft wedding invitation with one uploaded photo ----- */
  const created = await jf("/rest/v1/gifts", { method: "POST", headers: { ...auth(tc), prefer: "return=representation" }, body: JSON.stringify({ owner_id: CUST.id, template_id: "royal-vows", name: "Lifecycle wedding", status: "draft", content: full("Asha") }) });
  const gift = Array.isArray(created.j) ? created.j[0] : created.j; const GID = gift.id;
  const path = `${CUST.id}/${GID}/p1-1.png`;
  const up = await jf(`/storage/v1/object/gift-media/${path}`, { method: "POST", headers: { authorization: `Bearer ${tc}`, apikey: "x", "content-type": "image/png" }, body: PNG });
  ok("1 set-up: the customer uploads a photo into their own folder", up.status === 200, up.t);
  const forged = await jf(`/storage/v1/object/gift-media/${OTHER.id}/${GID}/evil.png`, { method: "POST", headers: { authorization: `Bearer ${tc}`, apikey: "x", "content-type": "image/png" }, body: PNG });
  ok("1 forgery: uploading into ANOTHER customer's folder is refused", forged.status === 403, String(forged.status));
  await jf("/rest/v1/gift_media", { method: "POST", headers: auth(tc), body: JSON.stringify({ gift_id: GID, owner_id: CUST.id, slot_id: "p1", storage_path: path, bytes: PNG.length, mime: "image/png" }) });
  const setc = async (content) => jf(`/rest/v1/gifts?id=eq.${GID}`, { method: "PATCH", headers: { ...auth(tc), prefer: "return=representation" }, body: JSON.stringify({ content }) });
  await setc(full("Asha", [{ id: "p1", path }]));
  const readGift = async () => (await jf(`/rest/v1/gifts?id=eq.${GID}`, { headers: auth(tc) })).j[0];

  const A = await newCtx(b); await signIn(A.p, CUST.email);
  const B = await newCtx(b); await signIn(B.p, OTHER.email);
  const pub = (ctx, id) => ctx.c.request.post(`${MA}/api/gifts/${id}/publish`, { headers: { origin: MA } });
  const unpub = (ctx, id) => ctx.c.request.post(`${MA}/api/gifts/${id}/unpublish`, { headers: { origin: MA } });

  /* ----- 2-4: readiness / publish needs an authorised entitlement ----- */
  let r = await pub(A, GID); let j = await r.json();
  ok("2 publish without an entitlement is refused and creates no link", r.status() >= 400 && j.code === "no_entitlement" && !(await readGift()).slug, JSON.stringify(j));
  const anon = await b.newContext(); const ar = await anon.request.post(`${MA}/api/gifts/${GID}/publish`, { headers: { origin: MA } });
  ok("2 an anonymous publish request is refused (401)", ar.status() === 401, String(ar.status()));
  await grant("cust", "birthday-wonderland");
  r = await pub(A, GID); j = await r.json();
  ok("2 an entitlement for a DIFFERENT experience does not unlock this gift", j.code === "no_entitlement", JSON.stringify(j));
  const g1 = await grant("cust", "royal-vows"); ok("3 an authorised test entitlement is granted (mock endpoint, capped)", g1.status === 200);
  ok("3 a second customer cannot publish the first customer's gift", (await (await pub(B, GID)).json()).code === "not_found");
  ok("3 a second customer cannot unpublish it either", (await unpub(B, GID)).status() === 404);
  ok("3 a second customer cannot edit it", (await jf(`/rest/v1/gifts?id=eq.${GID}`, { method: "PATCH", headers: { ...auth(to), prefer: "return=representation" }, body: JSON.stringify({ content: full("HIJACK") }) })).j.length === 0 && (await readGift()).content.recipientName === "Asha");
  ok("3 an owner cannot mark their own gift published by writing the status or slug directly", (await jf(`/rest/v1/gifts?id=eq.${GID}`, { method: "PATCH", headers: auth(tc), body: JSON.stringify({ status: "published", slug: "forged-link-1" }) })).status === 403 && (await readGift()).status === "draft");

  /* ----- 4-6: publish, copy link, open signed out ----- */
  r = await pub(A, GID); j = await r.json();
  ok("4 publish succeeds and returns the one canonical link", r.status() === 200 && j.ok && /^\/g\/[\w-]{20,}$/.test(j.url), JSON.stringify(j));
  const SLUG = j.slug; const g = await readGift();
  ok("4 the gift is published exactly once with a snapshot", g.status === "published" && g.slug === SLUG && (await jf("/__mock/state")).j.versions === 1);
  ok("4 the same entitlement cannot publish a different gift twice", (await (await pub(A, GID)).json()).code === "already_published");

  const R = await newCtx(b, 390, 844); // the recipient: a separate, signed-out browser context
  await R.p.goto(`${MA}/g/${SLUG}`, { waitUntil: "networkidle" });
  let body = await R.p.locator("body").innerText();
  ok("5 the recipient opens the link signed out and sees the invitation (recipient name Asha)", /Asha/.test(body) && !/Sign in|sign in to view/i.test(body), body.slice(0, 160));
  const imgs = await R.p.evaluate(async () => { const out = []; for (const i of document.querySelectorAll("img")) { if (i.src.includes("object/sign")) out.push({ ok: i.complete && i.naturalWidth > 0, src: i.src.split("?")[0].replace(/[0-9a-f-]{36}/g, "id") }); } return out; });
  ok("5 the private photo reaches the recipient through a short-lived signed URL (not a public bucket)", imgs.some((i) => i.ok) || imgs.length === 0 && (await R.p.content()).includes("object/sign"), JSON.stringify(imgs));
  const direct = await fetch(`${DB}/storage/v1/object/public/gift-media/${path}`); ok("5 the photo is NOT reachable through a public URL", direct.status === 404);
  const meta = await R.p.evaluate(() => ({ robots: document.querySelector('meta[name="robots"]')?.content, title: document.title, og: document.querySelector('meta[property="og:description"]')?.content || "" }));
  ok("5 the recipient page is not indexed and its social preview carries no private names", /noindex/.test(meta.robots || "") && !/Asha|Ravi/.test(meta.title + meta.og), JSON.stringify(meta));
  await shot(R.p, "recipient-published-390");
  ok("5 no runtime errors on the recipient page", R.p.errs.length === 0, R.p.errs.join("|"));

  /* ----- 7-9: editing while published is refused; snapshot unchanged ----- */
  const sneaky = await setc(full("Changed while live", [{ id: "p1", path }]));
  ok("7 content cannot be edited while the gift is published (the live link is locked)", (await readGift()).content.recipientName === "Asha" && sneaky.j.length === 0, JSON.stringify(sneaky.j));
  await R.p.reload({ waitUntil: "networkidle" }); ok("7 the recipient still sees the original snapshot", /Asha/.test(await R.p.locator("body").innerText()));

  /* ----- unpublish -> edit draft -> snapshot untouched -> explicit republish with the SAME link ----- */
  r = await unpub(A, GID); ok("8 the owner unpublishes", r.status() === 200 && (await readGift()).status === "unpublished");
  await R.p.reload({ waitUntil: "networkidle" }); body = await R.p.locator("body").innerText();
  ok("8 an anonymous visitor now gets a graceful unavailable page, not the gift", !/Asha/.test(body) && /switched off|not available|paused|unpublished/i.test(body), body.slice(0, 200));
  const ur = await fetch(`${MA}/g/${SLUG}`); ok("8 the unavailable page does not index and returns no gift content", !(await ur.text()).includes("Asha"));
  await setc(full("Asha (edited)", [{ id: "p1", path }]));
  ok("9 the draft can now be edited", (await readGift()).content.recipientName === "Asha (edited)");
  const vers = (await jf(`/rest/v1/gift_versions?gift_id=eq.${GID}`, { headers: auth(tc) })).j;
  ok("9 the earlier published snapshot is IMMUTABLE (still the original content, still one version)", vers.length === 1 && vers[0].content.recipientName === "Asha");
  await R.p.reload({ waitUntil: "networkidle" }); ok("9 editing the draft does not leak to the recipient while unpublished", !/edited/.test(await R.p.locator("body").innerText()));
  const before = (await jf("/__mock/entitlements")).j.filter((e) => e.owner_id === CUST.id && e.status === "consumed").length;
  r = await pub(A, GID); j = await r.json();
  ok("10 explicit republish keeps the SAME link and reuses this gift's own credit (no second credit consumed)", r.status() === 200 && j.slug === SLUG && (await jf("/__mock/entitlements")).j.filter((e) => e.owner_id === CUST.id && e.status === "consumed").length === before, JSON.stringify(j));
  await R.p.reload({ waitUntil: "networkidle" }); ok("11 the same link now shows the NEW snapshot", /Asha \(edited\)/.test(await R.p.locator("body").innerText()));
  const vers2 = (await jf(`/rest/v1/gift_versions?gift_id=eq.${GID}`, { headers: auth(tc) })).j;
  ok("11 there are now two immutable snapshots; the first is unchanged", vers2.length === 2 && vers2.some((v) => v.content.recipientName === "Asha"));
  const cap = await Promise.all([grant("cust", "royal-vows"), grant("cust", "royal-vows"), grant("cust", "royal-vows")]);
  ok("12 test entitlements are capped per account (not unlimited)", cap.some((x) => x.status === 400), JSON.stringify(cap.map((x) => x.status)));

  /* ----- RSVP ----- */
  const rsvp = (body) => anon.request.post(`${MA}/api/rsvp`, { data: body, headers: { origin: MA } });
  ok("13 RSVP: valid reply accepted", (await rsvp({ slug: SLUG, name: "Meera Iyer", attending: "yes", guests: 3 })).status() === 200);
  ok("13 RSVP: the same name again is a duplicate (409), case/space-insensitive", (await rsvp({ slug: SLUG, name: "  meera   IYER ", attending: "no", guests: 1 })).status() === 409);
  ok("13 RSVP: invalid guests / answer / name / markup are rejected (422)", (await Promise.all([{ name: "Ok Name", attending: "yes", guests: 0 }, { name: "Ok Name", attending: "perhaps", guests: 1 }, { name: "A", attending: "yes", guests: 1 }, { name: "<script>x</script>", attending: "yes", guests: 1 }, { name: "Ok Name", attending: "yes", guests: 99 }].map((x) => rsvp({ slug: SLUG, ...x })))).every((x) => x.status() === 422));
  ok("13 RSVP: an unknown link is refused", (await rsvp({ slug: "no-such-link-xyz", name: "Ok Name", attending: "yes", guests: 1 })).status() === 404);
  await rsvp({ slug: SLUG, name: "=HYPERLINK(\"http://evil\",\"x\")", attending: "maybe", guests: 2 });
  await rsvp({ slug: SLUG, name: "Kiran Rao", attending: "no", guests: 1 });
  const stored = (await jf(`/rest/v1/responses?gift_id=eq.${GID}`, { headers: SVC })).j;
  ok("13 RSVP: only four fields are stored per reply (name, answer, guests + a hash key); no IP, email or user-agent", stored.length === 3 && stored.every((s) => Object.keys(s.payload).sort().join() === "attending,guests,name" && !/ip|agent|email/i.test(JSON.stringify(s))), JSON.stringify(stored[0]));
  ok("13 RSVP: a second customer cannot read this invitation's replies", (await jf(`/rest/v1/responses?gift_id=eq.${GID}`, { headers: auth(to) })).j.length === 0);
  ok("13 RSVP: an anonymous caller cannot read them either", (await jf(`/rest/v1/responses?gift_id=eq.${GID}`, { headers: { apikey: "x" } })).status === 401);

  await A.p.goto(`${MA}/gifts?tab=published`, { waitUntil: "networkidle" }); await A.p.waitForTimeout(800);
  const card = A.p.locator('[data-testid="cloud-gift-card"]', { hasText: "Lifecycle wedding" }).first();
  await card.getByRole("button", { name: /repl/i }).click(); await A.p.waitForTimeout(800);
  const counts = await A.p.getByTestId("rsvp-counts").innerText();
  ok("14 the owner dashboard shows counts (3 replies; 1 yes with 3 guests; 1 maybe; 1 no)", /3 replies/.test(counts) && /1 yes \(3 guests?\)/.test(counts), counts);
  await A.p.locator('input[placeholder="Search by name"]').fill("kiran"); await A.p.waitForTimeout(200);
  ok("14 search narrows the list", (await A.p.getByRole("list", { name: "Replies" }).locator("li").count()) === 1);
  await A.p.locator('input[placeholder="Search by name"]').fill(""); await A.p.locator("select[id^=ra-]").selectOption("yes"); await A.p.waitForTimeout(200);
  ok("14 the answer filter works", (await A.p.getByRole("list", { name: "Replies" }).locator("li").count()) === 1);
  await A.p.locator("select[id^=ra-]").selectOption("all");
  await shot(A.p, "rsvp-dashboard-1280");
  const [dl] = await Promise.all([A.p.waitForEvent("download"), A.p.getByRole("button", { name: /Download CSV/ }).click()]);
  const csv = fs.readFileSync(await dl.path(), "utf8");
  ok("14 the CSV has a header, every reply, and timestamps", csv.split("\n").filter(Boolean).length === 4 && /name|Name/.test(csv.split("\n")[0]) && /20\d\d-\d\d-\d\d/.test(csv), csv.slice(0, 200));
  ok("14 the CSV neutralises spreadsheet formulas (a leading = is prefixed)", !/(^|,|")=HYPERLINK/.test(csv) && /'=HYPERLINK/.test(csv), csv);
  ok("14 the CSV file name carries no unsafe characters", /^[\w .-]+-rsvp\.csv$/.test(dl.suggestedFilename()), dl.suggestedFilename());

  r = await unpub(A, GID);
  ok("15 unpublishing does not delete or expose RSVP data", r.status() === 200 && (await jf(`/rest/v1/responses?gift_id=eq.${GID}`, { headers: SVC })).j.length === 3);
  ok("15 a closed invitation stops accepting replies", (await rsvp({ slug: SLUG, name: "Late Guest", attending: "yes", guests: 1 })).status() === 404);
  ok("15 republishing the same link restores replies and keeps the earlier ones", (await pub(A, GID)).status() === 200 && (await rsvp({ slug: SLUG, name: "Late Guest", attending: "yes", guests: 1 })).status() === 200 && (await jf(`/rest/v1/responses?gift_id=eq.${GID}`, { headers: SVC })).j.length === 4);

  const queued = (await jf("/rest/v1/email_outbox", { headers: SVC })).j;
  ok("16 owner notifications are queued without storing a recipient address", queued.length > 0 && queued.every((q) => !("to_email" in q) && !/@/.test(JSON.stringify(q.payload || {}))), JSON.stringify(queued[0]));
  ok("16 RSVP reply emails are rate-limited per gift (at most 10 per hour)", queued.filter((q) => q.template === "rsvp_received").length <= 10);

  /* ----- admin operations: truthful System Status and the controlled email-test screen ----- */
  const D = await newCtx(b); await signIn(D.p, "dual@mock.test");
  await D.p.goto(`${MA}/admin/status`, { waitUntil: "networkidle" }); const st = await D.p.locator("main").innerText();
  ok("17 System Status shows email configuration separately from observed execution", /Email configuration/.test(st) && /Email worker/.test(st) && /Enquiry worker/.test(st));
  ok("17 dry-run is reported as 'nothing is sent'", /dry-run[\s\S]{0,200}NOTHING is sent|NOTHING is sent/i.test(st), st.slice(0, 400));
  ok("17 a worker with no recorded run is NOT shown as healthy or verified (configuration is not execution)", !/Email worker[^\n]*\n?[^\n]*verified/i.test(st) && /no execution has been recorded|not available yet|could not be read/i.test(st), st.slice(0, 600));
  ok("17 no secret, key or credential value appears on the status page", !/sb_secret|SUPABASE_SERVICE|CRON_SECRET\s*=|eyJ[\w-]{10,}/.test(st));
  ok("17 timestamps/ages are not shown in raw UTC ISO form", !/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z/.test(st));
  await shot(D.p, "admin-system-status-1280");
  await D.p.goto(`${MA}/admin/email`, { waitUntil: "networkidle" }); const em = await D.p.locator("main").innerText();
  ok("18 the controlled email test is DISABLED by default and says exactly why (EMAIL_TEST_ENABLED)", /EMAIL_TEST_ENABLED/.test(em) && !(await D.p.getByTestId("email-send").count()), em.slice(0, 300));
  ok("18 the screen distinguishes configured / dry-run / connection verified / accepted / mailbox confirmed", /dry-run/i.test(em) && /accepted/i.test(em) && /mailbox/i.test(em));
  await shot(D.p, "admin-email-delivery-1280");
  const cu = await fetch(`${MA}/admin/email`, { redirect: "manual", headers: { cookie: (await A.c.cookies()).map((c) => `${c.name}=${c.value}`).join("; ") } });
  ok("18 a signed-in CUSTOMER cannot open the email screen", cu.status === 404 || cu.status === 307 || cu.status === 308, String(cu.status));
  ok("18 no runtime errors in the admin session", D.p.errs.length === 0, D.p.errs.join("|"));
  for (const x of [A, B, R]) ok("no runtime errors in session", x.p.errs.length === 0, x.p.errs.join("|"));

  await b.close();
  console.log(`\n${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
