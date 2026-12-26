import test from "node:test";
import assert from "node:assert/strict";
import { classifyPublicKey, isAllowedSupabaseUrl, looksSecret } from "../../src/lib/supabase/config";
import { isOtpType, safeNext, defaultNextFor } from "../../src/lib/supabase/redirect";
import { CloudError, mapError } from "../../src/lib/cloud/errors";
import { mediaPath, validateMedia } from "../../src/lib/cloud/media";
import { toCloudContent, saveCloudGift, createCloudGift } from "../../src/lib/cloud/gifts";
import { badPhotoPaths, newSlug } from "../../src/lib/server/publish";
import { validateRsvp, rsvpDedupeKey } from "../../src/lib/server/rsvp";
import { emailAllowed } from "../../src/lib/server/admin";
import { payloadFromEnquiry } from "../../src/lib/submissions/supabase-store";
import { SLUG_RE } from "../../src/lib/gifts/repository";
import { friendlyAuthError } from "../../src/lib/auth";
import type { GiftContent } from "../../src/lib/templates/types";

const content = (photos: GiftContent["photos"] = []): GiftContent => ({ recipientName: "A", senderName: "B", occasion: "", eventDate: "", eventTime: "", location: "", message: "hi", accent: "plum", musicUrl: "", extras: {}, photos });
const OWNER = "11111111-1111-4111-8111-111111111111", GIFT = "22222222-2222-4222-8222-222222222222";

test("key classification accepts publishable/JWT and flags secret keys", () => {
  assert.equal(classifyPublicKey("sb_publishable_abc12345"), "publishable");
  assert.equal(classifyPublicKey("eyJhbGciOiJI.eyJyb2xlIjoiYW5vbiJ9.sig"), "legacy-jwt");
  assert.equal(classifyPublicKey("sb_secret_abc12345"), null);
  assert.equal(classifyPublicKey(""), null);
  assert.ok(looksSecret("sb_secret_abc"));
  assert.ok(!looksSecret("sb_publishable_abc"));
});
test("only https supabase hosts or local http URLs are allowed", () => {
  assert.ok(isAllowedSupabaseUrl("https://abcd.supabase.co"));
  assert.ok(isAllowedSupabaseUrl("http://localhost:54321"));
  assert.ok(!isAllowedSupabaseUrl("http://abcd.supabase.co"));
  assert.ok(!isAllowedSupabaseUrl("https://evil.example.com"));
  assert.ok(!isAllowedSupabaseUrl("https://supabase.co.evil.com"));
});
test("auth redirects stay on this site", () => {
  assert.equal(safeNext("/gifts", "/x"), "/gifts");
  for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "javascript:alert(1)", "", null, undefined]) assert.equal(safeNext(bad as string, "/x"), "/x", String(bad));
  assert.ok(isOtpType("recovery") && isOtpType("email") && isOtpType("signup") && !isOtpType("magiclink-x"));
  assert.equal(defaultNextFor("recovery"), "/account/reset-password");
});
test("error mapping gives safe messages and never leaks raw text", () => {
  assert.equal(mapError({ code: "42501", message: "permission denied for table x" }).code, "forbidden");
  assert.equal(mapError({ code: "23505", message: "dup" }).code, "duplicate");
  assert.equal(mapError(new TypeError("Failed to fetch")).code, "network");
  const e = mapError({ code: "99999", message: "secret internals SELECT * FROM x" });
  assert.ok(e instanceof CloudError && !e.message.includes("SELECT"));
});
test("friendly auth errors", () => {
  assert.match(friendlyAuthError({ code: "invalid_credentials" }).message, /don't match/);
  assert.match(friendlyAuthError({ code: "email_not_confirmed" }).message, /confirm your email/i);
  assert.match(friendlyAuthError({ status: 429 }).message, /Too many/);
  assert.doesNotMatch(friendlyAuthError({ code: "weird", message: "stack trace at line 3" }).message, /stack/);
});
test("media validation and paths", () => {
  assert.equal(validateMedia(new Blob(["x"], { type: "image/webp" })), null);
  assert.equal(validateMedia(new Blob(["x"], { type: "image/gif" }))?.code, "type");
  assert.equal(validateMedia(new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: "image/png" }))?.code, "too_large");
  const p = mediaPath(OWNER, GIFT, "photo-1", "image/webp");
  assert.ok(p.startsWith(`${OWNER}/${GIFT}/photo-1-`) && p.endsWith(".webp"));
  assert.ok(!mediaPath(OWNER, GIFT, "../../evil", "image/png").includes(".."));
});
test("cloud content never carries blob/object URLs or sample art", () => {
  const c = content([{ id: "p1", caption: "c", src: "blob:http://x/1", sampleSrc: "/s.webp" } as never]);
  const out = toCloudContent(c, { p1: `${OWNER}/${GIFT}/p1-abc.webp` });
  assert.equal(out.photos[0]!.path, `${OWNER}/${GIFT}/p1-abc.webp`);
  assert.ok(!("src" in out.photos[0]!) && !("sampleSrc" in out.photos[0]!));
});

// ---- optimistic save: a mocked PostgREST client ----
function mockDb(handler: (op: string, args: Record<string, unknown>) => { data?: unknown; error?: unknown }) {
  const calls: { op: string; args: Record<string, unknown> }[] = [];
  const chain = (table: string) => {
    const state: Record<string, unknown> = { table, filters: [] as unknown[] };
    const q: Record<string, unknown> = {};
    for (const m of ["select", "update", "insert", "eq", "order", "limit", "in", "is"]) q[m] = (...a: unknown[]) => { (state[m] = a); if (m === "eq") (state.filters as unknown[]).push(a); return q; };
    const done = () => { calls.push({ op: String(state.update ? "update" : state.insert ? "insert" : "select"), args: state }); return Promise.resolve(handler(String(state.update ? "update" : state.insert ? "insert" : "select"), state)); };
    q.maybeSingle = done; q.single = done; q.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => done().then(res, rej);
    return q;
  };
  return { db: { from: chain, auth: { getUser: async () => ({ data: { user: { id: OWNER } } }) } } as never, calls };
}
const ROW = { id: GIFT, template_id: "royal-vows", name: "n", slug: null, status: "draft", content: content(), expires_at: null, created_at: "t0", updated_at: "t1", published_at: null, client_draft_id: "d1" };

test("older local content never overwrites a newer cloud copy (optimistic save)", async () => {
  let n = 0;
  const { db, calls } = mockDb((op) => {
    n++;
    if (op === "update") return { data: null }; // no row matched the expected updated_at
    return { data: { ...ROW, updated_at: "t2-newer" } }; // follow-up read returns the newer cloud row
  });
  const r = await saveCloudGift(db, GIFT, { content: content() }, "t1");
  assert.equal(r.ok, false);
  if (!r.ok) { assert.equal(r.reason, "conflict"); assert.equal(r.cloud?.updatedAt, "t2-newer"); }
  assert.ok(n >= 2);
  const upd = calls.find((c) => c.op === "update")!;
  assert.deepEqual((upd.args.filters as unknown[][]).find((f) => f[0] === "updated_at"), ["updated_at", "t1"]);
});
test("a matching version saves and returns the new timestamp", async () => {
  const { db } = mockDb((op) => (op === "update" ? { data: [{ updated_at: "t9" }] } : { data: ROW }));
  const r = await saveCloudGift(db, GIFT, { content: content() }, "t1");
  assert.deepEqual(r, { ok: true, updatedAt: "t9" });
});
test("importing the same local draft twice returns the existing cloud gift (client_draft_id dedupe)", async () => {
  let inserts = 0;
  const { db } = mockDb((op) => {
    if (op === "insert") { inserts++; return { error: { code: "23505", message: "duplicate key" } }; }
    return { data: ROW };
  });
  const r = await createCloudGift(db, { templateId: "royal-vows", name: "n", content: content(), clientDraftId: "d1" });
  assert.equal(r.created, false); assert.equal(r.gift.id, GIFT); assert.equal(inserts, 1);
});

test("publish: slugs are unguessable and valid", () => {
  const set = new Set(Array.from({ length: 500 }, newSlug));
  assert.equal(set.size, 500);
  for (const s of set) assert.match(s, SLUG_RE);
});
test("publish: every photo path must be this gift's own, backed by a media row", () => {
  const own = `${OWNER}/${GIFT}/p1-abc.webp`;
  const mk = (...paths: (string | undefined)[]) => content(paths.map((path, i) => ({ id: `p${i}`, caption: "", ...(path ? { path } : {}) }) as never));
  assert.deepEqual(badPhotoPaths(OWNER, GIFT, mk(own), [own]), []);
  assert.deepEqual(badPhotoPaths(OWNER, GIFT, mk(undefined), []), []);
  const other = `33333333-3333-4333-8333-333333333333/${GIFT}/p1-abc.webp`;            // another tenant
  const trav = `${OWNER}/${GIFT}/../${GIFT}/p1.webp`;                                   // traversal
  const otherGift = `${OWNER}/44444444-4444-4444-8444-444444444444/p1.webp`;            // my other gift
  const noRow = `${OWNER}/${GIFT}/p9-zzz.webp`;                                         // right folder, no media row
  // every foreign/traversal path is rejected even if someone also planted a matching media row
  for (const bad of [other, trav, otherGift]) assert.deepEqual(badPhotoPaths(OWNER, GIFT, mk(bad), [own, bad]), [bad], bad);
  // right folder but no media row for it
  assert.equal(badPhotoPaths(OWNER, GIFT, mk(noRow), [own]).length, 1);
});

test("rsvp validation", () => {
  assert.equal(validateRsvp({ name: "  Asha   Rao ", attending: "yes", guests: 2 }).ok, true);
  const v = validateRsvp({ name: "  Asha   Rao ", attending: "yes", guests: 2 }); if (v.ok) assert.equal(v.value.name, "Asha Rao");
  for (const bad of [{ name: "A", attending: "yes", guests: 1 }, { name: "Asha", attending: "perhaps", guests: 1 }, { name: "Asha", attending: "yes", guests: 0 }, { name: "Asha", attending: "yes", guests: 11 }, { name: "Asha", attending: "yes", guests: 1.5 }, { name: "<b>x</b>", attending: "yes", guests: 1 }, { name: "Asha", attending: "yes", guests: "2" }]) assert.equal(validateRsvp(bad as never).ok, false, JSON.stringify(bad));
  assert.equal(rsvpDedupeKey("Asha  Rao"), rsvpDedupeKey(" asha rao "));
  assert.notEqual(rsvpDedupeKey("Asha Rao"), rsvpDedupeKey("Asha Rai"));
  assert.match(rsvpDedupeKey("x y"), /^[0-9a-f]{32}$/);
});
test("admin email allow-list is optional but binding when set", () => {
  assert.ok(emailAllowed("a@b.co", []));
  assert.ok(emailAllowed("a@b.co", ["a@b.co"]));
  assert.ok(!emailAllowed("x@b.co", ["a@b.co"]));
  assert.ok(!emailAllowed(undefined, ["a@b.co"]));
});
test("outbox payload carries contact details only, never gift content", () => {
  const p = payloadFromEnquiry({ id: "e1", type: "contact", name: "N", email: "n@x.co", phone: null, product_kind: "gift", product_id: "royal-vows", product_name: "The Royal Vows", configured_price_paise: 29900, message: "hello", source_page: "/contact", created_at: "2026-12-01T00:00:00Z" });
  assert.equal(p.submissionId, "e1"); assert.equal(p.privacyAcknowledged, "yes"); assert.match(p.configuredPrice!, /299/);
  assert.deepEqual(Object.keys(p).filter((k) => /photo|content|letter|response/i.test(k)), []);
});
