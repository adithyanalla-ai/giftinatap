#!/usr/bin/env node
/**
  * Tap For Surprise (formerly GiftInATap) live Supabase smoke test. RUN BY THE OWNER, against the dedicated Giftinatap project only.
 *
 *   node scripts/live-smoke.mjs                  # accounts, drafts, isolation, storage, RSVP, enquiry/outbox
 *   (V5.4) also covers My Media (needs migration 0007: reported as SKIPPED, never as passed, when it is not applied) and transaction history
 *   node scripts/live-smoke.mjs --with-publish   # also grants a zero-amount TEST entitlement and publishes (see the note printed at the end)
 *
 * Keys are read from environment variables ONLY (never arguments, never files, never printed):
 *   SUPABASE_URL                 https://<project-ref>.supabase.co
 *   SUPABASE_PUBLISHABLE_KEY     sb_publishable_...
 *   SUPABASE_SECRET_KEY          sb_secret_...     (creates synthetic confirmed users and acts as the server)
 * It creates two synthetic users with random emails and in-memory random passwords, exercises the real project through the same
 * APIs the app uses, and removes what it can afterwards. Every check below can genuinely fail; none is unconditional.
 */
import { createClient } from "@supabase/supabase-js";
import { randomBytes, randomUUID } from "node:crypto";

const URL_ = (process.env.SUPABASE_URL ?? "").replace(/\/+$/, "");
const PUB = process.env.SUPABASE_PUBLISHABLE_KEY ?? "";
const SEC = process.env.SUPABASE_SECRET_KEY ?? "";
const WITH_PUBLISH = process.argv.includes("--with-publish");
if (!/^https:\/\/[a-z0-9]{16,24}\.supabase\.co$/.test(URL_) || !PUB.startsWith("sb_publishable_") || !SEC.startsWith("sb_secret_")) {
  console.error("Set SUPABASE_URL (https://<ref>.supabase.co), SUPABASE_PUBLISHABLE_KEY (sb_publishable_...) and SUPABASE_SECRET_KEY (sb_secret_...) in your environment first.");
  process.exit(2);
}
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL_, SEC, opts);
const anon = createClient(URL_, PUB, opts);

let pass = 0, fail = 0, skipped = 0; const failures = [];
const check = (name, cond, extra = "") => { if (cond) { pass++; console.log(`  PASS  ${name}`); } else { fail++; failures.push(name); console.log(`  FAIL  ${name} ${extra}`); } };
/** True when the call was refused, or it changed/returned no rows. */
const denied = (r) => !!r.error || r.data == null || (Array.isArray(r.data) && r.data.length === 0);
const run = randomBytes(4).toString("hex");
const users = [];

async function makeUser(tag) {
  const email = `giat-smoke-${run}-${tag}@example.com`;
  const password = randomBytes(18).toString("base64url") + "aA1!";
  const c = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (c.error) throw new Error(`createUser failed: ${c.error.message}`);
  const db = createClient(URL_, PUB, opts);
  const s = await db.auth.signInWithPassword({ email, password });
  if (s.error) throw new Error(`signIn failed: ${s.error.message}`);
  const u = { id: c.data.user.id, email, db };
  users.push(u); return u;
}
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const content = (photos = []) => ({ recipientName: "Smoke", senderName: "Test", occasion: "", eventDate: "", eventTime: "", location: "", message: "synthetic", accent: "plum", musicUrl: "", extras: {}, photos });

async function main() {
  console.log(`Project ${URL_.replace(/^https:\/\/(.{4}).*(\.supabase\.co)$/, "https://$1…$2")}  run ${run}${WITH_PUBLISH ? "  (with publish)" : ""}\n`);
  const A = await makeUser("a"), B = await makeUser("b");

  console.log("1. Accounts and profiles");
  const pa = await A.db.from("profiles").select("id").eq("id", A.id);
  check("signup trigger created A's profile", pa.data?.length === 1, pa.error?.message);
  const ra = await A.db.from("user_roles").select("role").eq("user_id", A.id);
  check("A holds the customer role only", ra.data?.length === 1 && ra.data[0].role === "customer", JSON.stringify(ra.data));
  check("A cannot read B's profile", denied(await A.db.from("profiles").select("id").eq("id", B.id)));
  check("A cannot grant themselves a role", !!(await A.db.from("user_roles").insert({ user_id: A.id, role: "admin" })).error);
  check("anonymous visitors read no profiles", denied(await anon.from("profiles").select("id")));

  console.log("2. Cloud drafts (row-level security and column grants)");
  const draftId = `smoke-${run}-1`;
  const ins = await A.db.from("gifts").insert({ owner_id: A.id, template_id: "royal-vows", name: "Smoke gift", content: content(), client_draft_id: draftId, status: "draft" }).select("id, status, slug, updated_at").single();
  check("A creates a draft", !ins.error && ins.data?.status === "draft" && ins.data?.slug === null, ins.error?.message);
  const gid = ins.data?.id;
  if (!gid) throw new Error("draft creation failed, cannot continue");
  check("a duplicate client_draft_id is refused (import dedupe)", (await A.db.from("gifts").insert({ owner_id: A.id, template_id: "royal-vows", name: "dup", content: content(), client_draft_id: draftId })).error?.code === "23505");
  check("a forged slug on insert is refused", !!(await A.db.from("gifts").insert({ owner_id: A.id, template_id: "royal-vows", name: "forge", content: content(), slug: "forgedslug12345" })).error);
  check("a forged slug on update is refused", !!(await A.db.from("gifts").update({ slug: "forgedslug12345" }).eq("id", gid)).error);
  check("A cannot self-publish by setting status", denied(await A.db.from("gifts").update({ status: "published" }).eq("id", gid).select("id")));
  const upd = await A.db.from("gifts").update({ name: "Renamed" }).eq("id", gid).eq("updated_at", ins.data.updated_at).select("updated_at");
  check("an update with the right version succeeds", upd.data?.length === 1, upd.error?.message);
  const stale = await A.db.from("gifts").update({ name: "Stale" }).eq("id", gid).eq("updated_at", ins.data.updated_at).select("id");
  check("an update with a stale version changes nothing (older local never overwrites newer cloud)", stale.data?.length === 0, JSON.stringify(stale.data));
  check("B cannot read A's gift", denied(await B.db.from("gifts").select("id").eq("id", gid)));
  check("B cannot update A's gift", denied(await B.db.from("gifts").update({ name: "hijack" }).eq("id", gid).select("id")));
  check("B cannot delete A's gift", denied(await B.db.from("gifts").delete().eq("id", gid).select("id")));
  check("anonymous visitors read no gifts", denied(await anon.from("gifts").select("id")));
  check("A's gift is intact after B's attempts", (await A.db.from("gifts").select("name").eq("id", gid).single()).data?.name === "Renamed");

  console.log("3. Private photo storage");
  const mine = `${A.id}/${gid}/p1-${run}.png`;
  const up = await A.db.storage.from("gift-media").upload(mine, PNG, { contentType: "image/png" });
  check("A uploads into their own folder", !up.error, up.error?.message);
  const mrow = await A.db.from("gift_media").insert({ gift_id: gid, owner_id: A.id, slot_id: "p1", storage_path: mine, bytes: PNG.length, mime: "image/png" });
  check("A records the media row", !mrow.error, mrow.error?.message);
  check("A cannot upload into B's folder", !!(await A.db.storage.from("gift-media").upload(`${B.id}/${randomUUID()}/x.png`, PNG, { contentType: "image/png" })).error);
  check("a GIF is refused by the bucket", !!(await A.db.storage.from("gift-media").upload(`${A.id}/${gid}/g-${run}.gif`, Buffer.from("GIF89a"), { contentType: "image/gif" })).error);
  check("a file over 5 MiB is refused", !!(await A.db.storage.from("gift-media").upload(`${A.id}/${gid}/big-${run}.png`, Buffer.alloc(5 * 1024 * 1024 + 1), { contentType: "image/png" })).error);
  check("B cannot download A's photo", !!(await B.db.storage.from("gift-media").download(mine)).error);
  const bSigned = await B.db.storage.from("gift-media").createSignedUrl(mine, 60);
  check("B cannot obtain a signed URL for A's photo", !!bSigned.error || !bSigned.data?.signedUrl);
  const sg = await A.db.storage.from("gift-media").createSignedUrl(mine, 60);
  check("A gets a signed URL for their own photo", !!sg.data?.signedUrl, sg.error?.message);
  if (sg.data?.signedUrl) check("the signed URL serves the image", (await fetch(sg.data.signedUrl)).status === 200);
  check("the bucket is private (a public URL does not serve the image)", (await fetch(`${URL_}/storage/v1/object/public/gift-media/${mine}`)).status >= 400);
  check("a media row pointing into B's folder is refused", !!(await A.db.from("gift_media").insert({ gift_id: gid, owner_id: A.id, slot_id: "p2", storage_path: `${B.id}/${gid}/x.png`, bytes: 1, mime: "image/png" })).error);

  console.log("4. Publishing is server-only and entitlement-gated");
  check("A cannot call the publish function", !!(await A.db.rpc("publish_gift_with_entitlement", { p_gift: gid, p_entitlement: randomUUID(), p_slug: "abcdefgh12345678" })).error);
  check("A cannot call the test-grant function", !!(await A.db.rpc("grant_test_entitlement", { p_owner: A.id, p_template: "royal-vows", p_actor: A.id, p_reason: "self grant attempt" })).error);
  check("A cannot create an entitlement", !!(await A.db.from("entitlements").insert({ owner_id: A.id, template_id: "royal-vows" })).error);
  check("publishing without a valid entitlement is refused even for the server", !!(await admin.rpc("publish_gift_with_entitlement", { p_gift: gid, p_entitlement: randomUUID(), p_slug: "abcdefgh12345678" })).error);

  let slug = null;
  if (WITH_PUBLISH) {
    const reason = `live smoke ${run}`;
    const entA = await admin.rpc("grant_test_entitlement", { p_owner: A.id, p_template: "royal-vows", p_actor: A.id, p_reason: reason });
    check("a zero-amount test entitlement is granted and audited", !entA.error && !!entA.data, entA.error?.message);
    const entB = await admin.rpc("grant_test_entitlement", { p_owner: B.id, p_template: "royal-vows", p_actor: B.id, p_reason: reason });
    check("a second test entitlement is granted to B", !entB.error && !!entB.data, entB.error?.message);
    check("B cannot see A's entitlement", denied(await B.db.from("entitlements").select("id").eq("id", entA.data)));
    check("B's entitlement cannot publish A's gift", !!(await admin.rpc("publish_gift_with_entitlement", { p_gift: gid, p_entitlement: entB.data, p_slug: "bbbbbbbb11111111" })).error);
    slug = randomBytes(18).toString("base64url");
    const pub = await admin.rpc("publish_gift_with_entitlement", { p_gift: gid, p_entitlement: entA.data, p_slug: slug });
    check("A's own entitlement publishes the gift", !pub.error, pub.error?.message);
    const g = await admin.from("gifts").select("status, slug, published_version_id, published_at").eq("id", gid).single();
    check("status, slug, snapshot version and timestamp are set", g.data?.status === "published" && g.data?.slug === slug && !!g.data?.published_version_id && !!g.data?.published_at, JSON.stringify(g.data));
    check("A can no longer edit the published gift", denied(await A.db.from("gifts").update({ name: "edit after publish" }).eq("id", gid).select("id")));
    check("anonymous visitors cannot read snapshots", denied(await anon.from("gift_versions").select("id")));
    check("B cannot read A's snapshot", denied(await B.db.from("gift_versions").select("id").eq("gift_id", gid)));
    const un = await admin.rpc("unpublish_gift", { p_gift: gid, p_actor: A.id });
    check("unpublish works", !un.error, un.error?.message);
    const rep = await admin.rpc("publish_gift_with_entitlement", { p_gift: gid, p_entitlement: entA.data, p_slug: slug });
    check("republish keeps the same link with the same credit", !rep.error, rep.error?.message);
    check("a different slug cannot replace a published link", !!(await admin.rpc("publish_gift_with_entitlement", { p_gift: gid, p_entitlement: entA.data, p_slug: "zzzzzzzz99999999" })).error);
  } else console.log("  (skipped: pass --with-publish to test entitlement grant, publish, unpublish and republish)");

  console.log("5. RSVP responses");
  check("anonymous visitors cannot insert responses directly", !!(await anon.from("responses").insert({ gift_id: gid, kind: "rsvp", payload: { name: "x" } })).error);
  check("customers cannot insert responses directly", !!(await B.db.from("responses").insert({ gift_id: gid, kind: "rsvp", payload: { name: "x" } })).error);
  const k = "a".repeat(32);
  const r1 = await admin.from("responses").insert({ gift_id: gid, kind: "rsvp", dedupe_key: k, payload: { name: "Guest", attending: "yes", guests: 2 } });
  check("the server stores an RSVP", !r1.error, r1.error?.message);
  check("a duplicate reply for the same guest is refused by the database", (await admin.from("responses").insert({ gift_id: gid, kind: "rsvp", dedupe_key: k, payload: { name: "Guest" } })).error?.code === "23505");
  check("the owner sees the response", (await A.db.from("responses").select("id").eq("gift_id", gid)).data?.length === 1);
  check("B cannot see the response", denied(await B.db.from("responses").select("id").eq("gift_id", gid)));

  console.log("6. Enquiries and the notification outbox");
  const rk = `smoke${run}${randomBytes(4).toString("hex")}`;
  const enq = await admin.from("enquiries").insert({ request_key: rk, type: "contact", name: "Smoke Test", email: "smoke@example.com", message: "synthetic enquiry", source_page: "/contact", privacy_acknowledged: true }).select("id").single();
  check("the server stores an enquiry", !enq.error, enq.error?.message);
  check("a repeated request key is refused (idempotent)", (await admin.from("enquiries").insert({ request_key: rk, type: "contact", name: "x", email: "x@example.com", source_page: "/c", privacy_acknowledged: true })).error?.code === "23505");
  const ob = await admin.from("notification_outbox").insert({ enquiry_id: enq.data?.id, provider: "formspree" });
  check("the outbox row is queued", !ob.error, ob.error?.message);
  check("customers cannot read enquiries", denied(await A.db.from("enquiries").select("id")));
  check("customers cannot read the outbox", denied(await A.db.from("notification_outbox").select("id")));
  check("anonymous visitors cannot insert enquiries", !!(await anon.from("enquiries").insert({ request_key: rk + "x", type: "contact", name: "x", email: "x@example.com", source_page: "/c", privacy_acknowledged: true })).error);
  const cl = await admin.rpc("claim_due_notifications", { p_limit: 50, p_worker: `smoke-${run}` });
  const claimed = (cl.data ?? []).find((r) => r.enquiry_id === enq.data?.id);
  check("the worker can claim a due notification", !cl.error && !!claimed, cl.error?.message);
  if (claimed) {
    const fin = await admin.rpc("finish_notification", { p_id: claimed.id, p_http: 500, p_error: "synthetic failure" });
    check("a failure is recorded", !fin.error, fin.error?.message);
    const st = await admin.from("notification_outbox").select("status, attempts").eq("id", claimed.id).single();
    check("status is 'failed' with the attempt counted (it will be retried with back-off)", st.data?.status === "failed" && st.data?.attempts === 1, JSON.stringify(st.data));
  }
  check("a customer cannot call the worker functions", !!(await A.db.rpc("claim_due_notifications", { p_limit: 1, p_worker: "x" })).error);

  console.log("7. Server-only table");
  check("the server credential has no access to payment_events (by design)", !!(await admin.from("payment_events").select("*").limit(1)).error);


  console.log("8. My Media library (migration 0007)");
  const probe = await A.db.from("media_assets").select("id").limit(1);
  if (probe.error && /does not exist|schema cache|relation/i.test(probe.error.message)) {
    skipped++; console.log("  SKIPPED  media_assets is not in this project: apply 0007_media_library.sql first. Nothing in this section was tested.");
  } else {
    const bucket = await admin.storage.getBucket("media-library");
    check("the media-library bucket exists and is private", !bucket.error && bucket.data?.public === false, bucket.error?.message);
    check("the bucket has a size cap and a type allowlist", !!bucket.data?.file_size_limit && (bucket.data?.allowed_mime_types ?? []).length > 0, JSON.stringify({ cap: bucket.data?.file_size_limit }));
    // A separate draft, so the checks below also work after section 4 published the first gift (published gifts are locked).
    const gmIns = await A.db.from("gifts").insert({ owner_id: A.id, template_id: "royal-vows", name: "Media smoke", content: content(), client_draft_id: `smoke-${run}-m1`, status: "draft" }).select("id").single();
    check("A creates a separate draft for the media checks", !gmIns.error && !!gmIns.data?.id, gmIns.error?.message);
    const gm = gmIns.data?.id;
    const aid = randomUUID(), apath = `${A.id}/${aid}.png`;
    const rowA = { id: aid, owner_id: A.id, kind: "image", source: "upload", name: "smoke.png", mime: "image/png", bytes: PNG.length, storage_path: apath };
    const i1 = await A.db.from("media_assets").insert(rowA).select("id, status").single();
    check("A registers a media item (it starts as pending)", !i1.error && i1.data?.status === "pending", i1.error?.message);
    check("A cannot register an item as already ready", !!(await A.db.from("media_assets").insert({ ...rowA, id: randomUUID(), storage_path: `${A.id}/x1.png`, status: "ready" })).error);
    check("an item pointing into B's folder is refused", !!(await A.db.from("media_assets").insert({ ...rowA, id: randomUUID(), storage_path: `${B.id}/x2.png` })).error);
    check("an item registered for B is refused", !!(await A.db.from("media_assets").insert({ ...rowA, id: randomUUID(), owner_id: B.id, storage_path: `${B.id}/x3.png` })).error);
    check("a video labelled with an image type is refused", !!(await A.db.from("media_assets").insert({ ...rowA, id: randomUUID(), kind: "video", storage_path: `${A.id}/x4.png` })).error);
    check("an image over 5 MiB is refused", !!(await A.db.from("media_assets").insert({ ...rowA, id: randomUUID(), bytes: 5 * 1048576 + 1, storage_path: `${A.id}/x5.png` })).error);
    check("an unsupported type is refused", !!(await A.db.from("media_assets").insert({ ...rowA, id: randomUUID(), mime: "text/html", storage_path: `${A.id}/x6.html` })).error);
    check("B cannot see A's media", denied(await B.db.from("media_assets").select("id").eq("id", aid)));
    check("anonymous visitors see no media", denied(await anon.from("media_assets").select("id")));
    const flip = await A.db.from("media_assets").update({ status: "ready" }).eq("id", aid).select("id");
    check("A cannot mark an item ready themselves", !!flip.error || (flip.data ?? []).length === 0);
    check("...and it is still pending", (await admin.from("media_assets").select("status").eq("id", aid).single()).data?.status === "pending");
    check("A can rename their own item", !(await A.db.from("media_assets").update({ name: "renamed.png" }).eq("id", aid).select("id")).error);
    check("B cannot rename A's item", denied(await B.db.from("media_assets").update({ name: "stolen" }).eq("id", aid).select("id")));

    const up = await A.db.storage.from("media-library").upload(apath, PNG, { contentType: "image/png" });
    check("A uploads the object to their own registered path", !up.error, up.error?.message);
    check("A cannot upload to a path with no registered item", !!(await A.db.storage.from("media-library").upload(`${A.id}/${randomUUID()}.png`, PNG, { contentType: "image/png" })).error);
    check("B cannot upload into A's folder", !!(await B.db.storage.from("media-library").upload(`${A.id}/${randomUUID()}.png`, PNG, { contentType: "image/png" })).error);
    check("B cannot sign a link to A's object", !!(await B.db.storage.from("media-library").createSignedUrl(apath, 60)).error);
    check("B cannot download A's object", !!(await B.db.storage.from("media-library").download(apath)).error);
    check("anonymous visitors cannot read the object", !!(await anon.storage.from("media-library").download(apath)).error);
    check("A can sign a link to their own object", !(await A.db.storage.from("media-library").createSignedUrl(apath, 60)).error);

    const a2 = await A.db.from("gifts").update({ content: content([{ id: "p1", caption: "", assetId: aid }]) }).eq("id", gm).select("id");
    check("a pending item cannot be attached to a gift", !!a2.error || (a2.data ?? []).length === 0, "");
    // The HTTP verify route is not reachable from this script, so the server's final step is performed here directly: the object must
    // exist with exactly the declared size before the row is flipped. (The route itself is covered by unit tests and manual verification.)
    const listed = await admin.storage.from("media-library").list(A.id, { search: `${aid}.png`, limit: 5 });
    const size = Number(listed.data?.find((o) => o.name === `${aid}.png`)?.metadata?.size);
    check("the stored object has exactly the declared size", size === PNG.length, `stored ${size}, declared ${PNG.length}`);
    const ready = await admin.from("media_assets").update({ status: "ready" }).eq("id", aid).select("status").single();
    check("the server marks a verified item ready", !ready.error && ready.data?.status === "ready", ready.error?.message);
    const a3 = await A.db.from("gifts").update({ content: content([{ id: "p1", caption: "", assetId: aid }]) }).eq("id", gm).select("id");
    check("a ready item attaches to A's own gift", !a3.error && (a3.data ?? []).length === 1, a3.error?.message);
    check("the attachment is recorded for A", ((await A.db.from("gift_assets").select("asset_id").eq("asset_id", aid)).data ?? []).length === 1);
    const gB = await B.db.from("gifts").insert({ owner_id: B.id, template_id: "royal-vows", name: "B gift", content: content(), client_draft_id: `smoke-${run}-b1`, status: "draft" }).select("id").single();
    const steal = await B.db.from("gifts").update({ content: content([{ id: "p1", caption: "", assetId: aid }]) }).eq("id", gB.data?.id).select("id");
    check("B cannot attach A's media to B's gift", !!steal.error || (steal.data ?? []).length === 0, "");
    const del1 = await A.db.rpc("delete_media_asset", { p_asset: aid });
    check("an item used by a gift cannot be deleted", !!del1.error);
    const use = await A.db.rpc("my_media_usage");
    check("A can read their own usage summary", !use.error && use.data != null, use.error?.message);
    check("a customer cannot read the all-accounts storage overview", !!(await A.db.rpc("admin_storage_overview", { p_limit: 5 })).error);
    check("a customer cannot change a storage limit", !!(await A.db.rpc("admin_set_account_quota", { p_owner: A.id, p_bytes: 5368709120, p_reason: "self service" })).error);
    await A.db.from("gifts").update({ content: content() }).eq("id", gm);
    const del2 = await A.db.rpc("delete_media_asset", { p_asset: aid });
    check("once detached, the item can be deleted", !del2.error, del2.error?.message);
    check("the row is gone", denied(await A.db.from("media_assets").select("id").eq("id", aid)));
    await A.db.storage.from("media-library").remove([apath]);
    const after = await admin.storage.from("media-library").list(A.id, { search: `${aid}.png`, limit: 5 });
    check("the stored object is removed after deletion", !(after.data ?? []).some((o) => o.name === `${aid}.png`));
  }

  console.log("9. Transaction history and entitlements");
  const ordProbe = await A.db.from("orders").select("id").limit(1);
  check("A can read their own orders table without error", !ordProbe.error, ordProbe.error?.message);
  check("A cannot read B's orders", denied(await A.db.from("orders").select("id").eq("owner_id", B.id)));
  check("anonymous visitors cannot read orders", denied(await anon.from("orders").select("id")));
  check("A cannot create an order", !!(await A.db.from("orders").insert({ owner_id: A.id, amount_paise: 0, payment_status: "paid" })).error);
  const updO = await A.db.from("orders").update({ payment_status: "paid" }).eq("owner_id", A.id).select("id");
  check("A cannot change an order's payment status", !!updO.error || (updO.data ?? []).length === 0);
  const updE = await A.db.from("entitlements").update({ status: "unused" }).eq("owner_id", A.id).select("id");
  check("A cannot change an entitlement", !!updE.error || (updE.data ?? []).length === 0);
  check("A cannot read B's entitlements or order items", denied(await A.db.from("entitlements").select("id").eq("owner_id", B.id)) && denied(await A.db.from("order_items").select("order_id").limit(1).eq("order_id", randomUUID())));
  if (WITH_PUBLISH) {
    const mine = await A.db.from("orders").select("id, payment_status, amount_paise");
    check("A's own test credit appears in A's history as a waived zero-amount order", (mine.data ?? []).some((o) => o.payment_status === "waived" && o.amount_paise === 0), JSON.stringify(mine.data));
    const theirs = await B.db.from("orders").select("id, owner_id");
    check("B's history holds only B's orders", (theirs.data ?? []).every((o) => o.owner_id === B.id));
  } else console.log("  (skipped: pass --with-publish to check a real order row appears only for its owner)");

  return { enquiry: enq.data?.id };
}

async function cleanup() {
  console.log("\nCleanup");
  for (const u of users) {
    const folders = await admin.storage.from("gift-media").list(u.id, { limit: 100 });
    for (const f of folders.data ?? []) {
      const files = await admin.storage.from("gift-media").list(`${u.id}/${f.name}`, { limit: 100 });
      const paths = (files.data ?? []).map((x) => `${u.id}/${f.name}/${x.name}`);
      if (paths.length) await admin.storage.from("gift-media").remove(paths);
    }
    const libs = await admin.storage.from("media-library").list(u.id, { limit: 100 });
    const lp = (libs.data ?? []).map((x) => `${u.id}/${x.name}`);
    if (lp.length) await admin.storage.from("media-library").remove(lp);
    const del = await u.db.from("gifts").delete().eq("owner_id", u.id).select("id");
    const rm = await admin.auth.admin.deleteUser(u.id);
    console.log(`  ${u.email}: gifts removed ${del.data?.length ?? 0}; account ${rm.error ? "NOT removed (" + rm.error.message + ")" : "removed"}`);
  }
}

let outcome = null;
try { outcome = await main(); } catch (e) { fail++; failures.push("fatal: " + e.message); console.error("\nFATAL:", e.message); }
await cleanup().catch((e) => console.error("cleanup error:", e.message));
console.log(`\nLIVE SMOKE: PASSED ${pass}  FAILED ${fail}${skipped ? `  SKIPPED ${skipped} section(s) (not tested)` : ""}`);
if (failures.length) console.log("Failures:\n - " + failures.join("\n - "));
if (WITH_PUBLISH) console.log(`\nNote: a test entitlement creates a waived order, which the database keeps on purpose (orders are never deleted), so the two synthetic accounts giat-smoke-${run}-a/b@example.com may remain. They are harmless; delete them later in the Supabase dashboard (Authentication > Users) once their orders have been removed with SQL, or leave them.`);
if (outcome?.enquiry) console.log(`\nSynthetic enquiry cleanup (SQL editor):\n  delete from public.enquiries where request_key like 'smoke${run}%';`);
process.exit(fail ? 1 : 0);
