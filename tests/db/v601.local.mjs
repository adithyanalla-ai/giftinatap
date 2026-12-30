/**
 * V6.0.1 database checks (migration 0013): music and audio removal. Runs ALL migrations against an in-process Postgres (PGlite).
 * LOCAL database test, not a verification of the hosted project:  node tests/db/v601.local.mjs
 */
import { PGlite } from "@electric-sql/pglite"; import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync, readdirSync } from "node:fs";
import { execSync } from "node:child_process";
const setup = readFileSync(new URL("./rls.test.mjs", import.meta.url), "utf8").match(/await db\.exec\(`([\s\S]*?)`\);/)[1];
const db = new PGlite({ extensions: { pgcrypto } });
let pass = 0, fail = 0;
const ok = (n, c, d = "") => { if (c) { pass++; console.log("PASS ", n); } else { fail++; console.log("FAIL ", n, d); } };
await db.exec(setup);
const dir = new URL("../../supabase/migrations/", import.meta.url);
const files = readdirSync(dir).filter((x) => x.endsWith(".sql")).sort();
// Apply everything up to 0012 first so we can seed a "pre-V6.0.1" database with music and audio, then apply 0013.
for (const f of files.filter((x) => x < "0013")) await db.exec(readFileSync(new URL(f, dir), "utf8"));
const as = async (uid, role, fn) => { await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false);`); try { return await fn(); } finally { await db.exec("reset role"); } };
const q = async (sql, p) => (await db.query(sql, p)).rows;
const fails = async (fn, re = /./) => { try { await fn(); return false; } catch (e) { return re.test(e.message); } };
const A = "aaaaaaaa-0000-0000-0000-00000000000a";
await db.query("insert into auth.users (id, email, email_confirmed_at) values ($1,'alice@example.invalid', now())", [A]);
ok("migration 0012 is unchanged since the V6.0 merge commit", (() => { try { execSync("git diff --quiet 56fb5b3 -- supabase/migrations/0001_init.sql supabase/migrations/0012_razorpay_payments.sql", { stdio: "ignore" }); return true; } catch { return false; } })());

// ---- seed a legacy database: an audio asset, a draft with music + audio + video attachments ----
const AUD = "11111111-1111-4111-8111-111111111111", VID = "22222222-2222-4222-8222-222222222222";
await as(A, "authenticated", async () => {
  await db.query("insert into public.media_assets (id, owner_id, kind, name, mime, bytes, storage_path) values ($1,$2,'audio','old voice','audio/mpeg',1000,$3), ($4,$2,'video','clip','video/mp4',1000,$5)", [AUD, A, `${A}/${AUD}.mp3`, VID, `${A}/${VID}.mp4`]);
});
await as(null, "service_role", async () => { await db.query("update public.media_assets set status='ready', verified_at=now() where id in ($1,$2)", [AUD, VID]); });
const legacy = { recipientName: "R", musicUrl: "https://x.test/song.mp3", media: [{ id: "a", assetId: AUD, kind: "audio", chapter: "voice", title: "v" }, { id: "b", assetId: VID, kind: "video", chapter: "wish", title: "c" }] };
const g1 = (await as(A, "authenticated", () => q("insert into public.gifts (owner_id, template_id, name, content) values ($1,'little-memories','legacy',$2::jsonb) returning id", [A, JSON.stringify(legacy)])))[0].id;
const before = await q("select content from public.gifts where id=$1", [g1]);
ok("pre-0013: the legacy draft really carries music and an audio attachment", before[0].content.musicUrl && before[0].content.media.length === 2);

await db.exec(readFileSync(new URL(files.find((f) => f.startsWith("0013_")), dir), "utf8"));
await db.exec(readFileSync(new URL(files.find((f) => f.startsWith("0013_")), dir), "utf8")); // idempotent
ok("0013 applies twice without error", true);

// ---- nothing customer-owned is changed by the migration itself ----
const after = await q("select content from public.gifts where id=$1", [g1]);
ok("applying 0013 does not rewrite existing drafts", JSON.stringify(after[0].content) === JSON.stringify(before[0].content));
ok("applying 0013 does not delete the existing audio asset", (await q("select count(*)::int c from public.media_assets where kind='audio'"))[0].c === 1);
ok("draft links to legacy audio are released so the owner can delete it", (await q("select count(*)::int c from public.gift_assets where asset_id=$1", [AUD]))[0].c === 0);
ok("the bucket no longer lists audio types", !(await q("select allowed_mime_types t from storage.buckets where id='media-library'"))[0].t.some((m) => m.startsWith("audio/")));

// ---- no new audio rows ----
const NEW = "33333333-3333-4333-8333-333333333333";
ok("a customer cannot register a new audio asset", await fails(() => as(A, "authenticated", () => db.query("insert into public.media_assets (id, owner_id, kind, name, mime, bytes, storage_path) values ($1,$2,'audio','new','audio/wav',1000,$3)", [NEW, A, `${A}/${NEW}.wav`])), /audio files are not accepted/));
ok("a customer cannot register audio disguised as a video kind", await fails(() => as(A, "authenticated", () => db.query("insert into public.media_assets (id, owner_id, kind, name, mime, bytes, storage_path) values ($1,$2,'video','new','audio/mpeg',1000,$3)", [NEW, A, `${A}/${NEW}.mp4`]))));
ok("a customer can still register an image", !(await fails(() => as(A, "authenticated", () => db.query("insert into public.media_assets (id, owner_id, kind, name, mime, bytes, storage_path) values ($1,$2,'image','pic','image/png',1000,$3)", [NEW, A, `${A}/${NEW}.png`])))));
ok("a customer can still register a video", !(await fails(() => as(A, "authenticated", () => db.query("insert into public.media_assets (id, owner_id, kind, name, mime, bytes, storage_path) values ($1,$2,'video','clip2','video/webm',1000,$3)", ["44444444-4444-4444-8444-444444444444", A, `${A}/44444444-4444-4444-8444-444444444444.webm`])))));
ok("the owner can still rename the legacy audio asset", !(await fails(() => as(A, "authenticated", () => db.query("update public.media_assets set name='renamed' where id=$1", [AUD])))));
ok("a legacy audio asset cannot be turned into a different audio mime", await fails(() => as(null, "service_role", () => db.query("update public.media_assets set mime='audio/wav' where id=$1", [AUD])), /audio files are not accepted/));
ok("the legacy audio asset can still be deleted by its owner through delete_media_asset (nothing is deleted automatically)", !(await fails(() => as(A, "authenticated", () => db.query("select public.delete_media_asset($1)", [AUD])))));

// ---- gifts.content is cleaned on every write (direct API writes included) ----
await as(A, "authenticated", () => db.query("update public.gifts set content = $2::jsonb where id=$1", [g1, JSON.stringify(legacy)]));
const c1 = (await q("select content from public.gifts where id=$1", [g1]))[0].content;
ok("an update through the API removes musicUrl", !("musicUrl" in c1));
ok("an update through the API drops the audio attachment and keeps the video", c1.media?.length === 1 && c1.media[0].kind === "video" && c1.recipientName === "R");
const g2 = (await as(A, "authenticated", () => q("insert into public.gifts (owner_id, template_id, name, content) values ($1,'little-memories','new',$2::jsonb) returning id, content", [A, JSON.stringify({ musicUrl: "https://x.test/a.mp3", media: [{ id: "z", assetId: AUD, kind: "audio", chapter: "c", title: "t" }] })])))[0];
ok("a new draft inserted with music and audio is stored without them", !("musicUrl" in g2.content) && !("media" in g2.content));
const g3 = (await as(A, "authenticated", () => q("insert into public.gifts (owner_id, template_id, name, content) values ($1,'little-memories','plain','{\"k\":1}'::jsonb) returning content", [A])))[0];
ok("a draft with no music is unchanged", JSON.stringify(g3.content) === '{"k":1}');
ok("strip_gift_audio is a no-op on non-objects and null", (await q("select public.strip_gift_audio(null) a, public.strip_gift_audio('[1]'::jsonb) b"))[0].b[0] === 1);
ok("a customer cannot call strip_gift_audio directly (service only)", await fails(() => as(A, "authenticated", () => db.query("select public.strip_gift_audio('{}'::jsonb)")), /permission denied/));

// ---- published snapshots are immutable and untouched by the migration ----
ok("the immutable snapshot table has no trigger from 0013", (await q("select count(*)::int c from pg_trigger where tgrelid='public.gift_versions'::regclass and tgname in ('gifts_strip_audio','media_assets_refuse_audio')"))[0].c === 0);
console.log(`\nV6.0.1 DB: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
