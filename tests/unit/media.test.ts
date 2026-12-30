import test from "node:test";
import assert from "node:assert/strict";

const store = new Map<string, string>();
(globalThis as unknown as { window: unknown }).window = { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k), key: (i: number) => [...store.keys()][i] ?? null, get length() { return store.size; }, clear: () => store.clear() } };

import { sniff, validateMediaFile } from "../../src/lib/media/sniff";
import { KIND_LIMITS, MIB, candidateMime, displayName, kindOfMime } from "../../src/lib/media/limits";
import { MAX_MEDIA_PER_CHAPTER, MAX_MEDIA_PER_GIFT, TEMPLATE_CHAPTERS, canAttach, validateAttachments, type MediaAttachment } from "../../src/lib/media/chapters";
import { contentAssetRefs } from "../../src/lib/media/refs";
import { assetProblem } from "../../src/lib/server/publish";
import { verifyUpload, type AssetRow, type ObjectReader } from "../../src/lib/server/media";
import { businessDetails, receiptHtml } from "../../src/lib/server/receipt";
import { filterTransactions, receiptState, reference, type Transaction } from "../../src/lib/commerce/transactions";
import { mapMediaError } from "../../src/lib/cloud/library";
import { keepLocalAsNewCloudDraft, getLink } from "../../src/lib/cloud/sync";
import { createDraft } from "../../src/lib/storage/drafts";
import { TEMPLATES, cloneSample } from "../../src/lib/templates/registry";
import type { GiftContent } from "../../src/lib/templates/types";

const bytes = (...b: (number | string)[]) => Uint8Array.from(b.flatMap((x) => (typeof x === "string" ? [...x].map((c) => c.charCodeAt(0)) : [x])));
const pad = (u: Uint8Array, n = 64) => { const o = new Uint8Array(Math.max(n, u.length)); o.set(u); return o; };
const JPEG = pad(bytes(0xff, 0xd8, 0xff, 0xe0)), PNG = pad(bytes(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a));
const MP4 = pad(bytes(0, 0, 0, 0x18, "ftypisom")), WEBM = pad(bytes(0x1a, 0x45, 0xdf, 0xa3)), WAV = pad(bytes("RIFF", 0, 0, 0, 0, "WAVE")), WEBP = pad(bytes("RIFF", 0, 0, 0, 0, "WEBP"));
const HTML = pad(bytes("<!doctype html><script>alert(1)</script>"));
const U = (n: number) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;

test("sniffing identifies real media by its first bytes and rejects markup or executables", () => {
  assert.equal(sniff(JPEG)?.family, "jpeg"); assert.equal(sniff(PNG)?.family, "png"); assert.equal(sniff(WEBP)?.family, "webp");
  assert.equal(sniff(MP4)?.family, "mp4"); assert.equal(sniff(WEBM)?.family, "webm"); assert.equal(sniff(WAV)?.family, "wav");
  assert.equal(sniff(HTML), null);
  assert.equal(sniff(pad(bytes("MZ", 0x90, 0)))?.family, undefined);
  assert.equal(sniff(bytes(1, 2, 3)), null);
});
test("validation: declared type must match the content, sizes are capped per kind, empty files are refused", () => {
  assert.equal(validateMediaFile({ declaredMime: "image/jpeg", bytes: 1000, head: JPEG }).ok, true);
  const renamed = validateMediaFile({ declaredMime: "image/jpeg", bytes: 1000, head: HTML });
  assert.equal(renamed.ok, false); if (!renamed.ok) assert.equal(renamed.code, "content");
  const wrong = validateMediaFile({ declaredMime: "image/png", bytes: 1000, head: JPEG });
  assert.equal(wrong.ok, false);
  const big = validateMediaFile({ declaredMime: "image/jpeg", bytes: 5 * MIB + 1, head: JPEG });
  assert.equal(big.ok, false); if (!big.ok) assert.equal(big.code, "too_large");
  assert.equal(validateMediaFile({ declaredMime: "video/mp4", bytes: 25 * MIB, head: MP4 }).ok, true);
  assert.equal(validateMediaFile({ declaredMime: "video/mp4", bytes: 25 * MIB + 1, head: MP4 }).ok, false);
  assert.equal(validateMediaFile({ declaredMime: "audio/wav", bytes: 1000, head: WAV }).ok, false); // V6.0.1: audio is refused at any size
  const empty = validateMediaFile({ declaredMime: "video/mp4", bytes: 0, head: MP4 }); assert.equal(empty.ok, false); if (!empty.ok) assert.equal(empty.code, "empty");
  const gif = validateMediaFile({ declaredMime: "image/gif", bytes: 10, head: JPEG }); assert.equal(gif.ok, false); if (!gif.ok) assert.equal(gif.code, "type");
  assert.equal(KIND_LIMITS.image.maxBytes, 5 * MIB); assert.equal(KIND_LIMITS.video.maxBytes, 25 * MIB); assert.equal((KIND_LIMITS as Record<string, unknown>).audio, undefined);
  assert.equal(kindOfMime("video/webm"), "video"); assert.equal(kindOfMime("application/pdf"), null);
  assert.equal(displayName("C:\\fakepath\\birthday<wish>.mp4").includes("\\"), false);
  assert.equal(typeof candidateMime("a.mp3", ""), "string");
});

const att = (over: Partial<MediaAttachment> & { id: string; assetId: string }): MediaAttachment => ({ kind: "video", chapter: "wish", title: "t", ...over });
test("chapters: only supported kinds attach, limits hold, duplicates and unknown parts are refused", () => {
  assert.equal(canAttach("birthday-wonderland", [], { chapter: "wish", kind: "video", assetId: U(1) }), null);
  assert.equal(canAttach("birthday-wonderland", [], { chapter: "wish", kind: "image", assetId: U(1) }), "kind");
  assert.equal(canAttach("will-you-be-mine", [], { chapter: "voice", kind: "video", assetId: U(1) }), "chapter");   // V6.0.1: the voice part no longer exists
  assert.equal(canAttach("will-you-be-mine", [], { chapter: "wish", kind: "audio", assetId: U(1) }), "chapter");
  for (const t of TEMPLATES) for (const ch of TEMPLATE_CHAPTERS[t.id] ?? []) assert.equal(canAttach(t.id, [], { chapter: ch.id, kind: "audio", assetId: U(1) }), "kind", `${t.id}/${ch.id} must refuse audio`);
  const two = [att({ id: "a", assetId: U(1) }), att({ id: "b", assetId: U(2) })];
  assert.equal(two.length, MAX_MEDIA_PER_CHAPTER);
  assert.equal(canAttach("birthday-wonderland", two, { chapter: "wish", kind: "video", assetId: U(3) }), "chapter_full");
  assert.equal(canAttach("birthday-wonderland", [att({ id: "a", assetId: U(1) })], { chapter: "wish", kind: "video", assetId: U(1) }), "duplicate");
  const six = Array.from({ length: MAX_MEDIA_PER_GIFT }, (_, i) => att({ id: String(i), assetId: U(i + 1), chapter: "film", kind: "video" }));
  assert.equal(canAttach("royal-vows", six, { chapter: "film", kind: "video", assetId: U(9) }), "gift_full");
  for (const t of TEMPLATES) for (const ch of TEMPLATE_CHAPTERS[t.id] ?? []) assert.deepEqual([...ch.kinds], ["video"], `${t.id}/${ch.id} offers video only`);
  for (const id of ["under-the-stars", "will-you-be-mine", "sorry-my-favourite-person", "reasons-youre-special"] as const) assert.equal(TEMPLATE_CHAPTERS[id].length, 0, `${id} had only audio moments, which were removed`);
});
test("validateAttachments rejects malformed ids and rule breaks, accepts a clean set", () => {
  assert.deepEqual(validateAttachments("birthday-wonderland", undefined), []);
  assert.deepEqual(validateAttachments("birthday-wonderland", [att({ id: "a", assetId: U(1) })]), []);
  assert.ok(validateAttachments("birthday-wonderland", [att({ id: "a", assetId: "not-a-uuid" })]).length);
  assert.ok(validateAttachments("will-you-be-mine", [att({ id: "a", assetId: U(1), chapter: "voice", kind: "video" })]).length);
});

const base = (): GiftContent => ({ ...cloneSample(TEMPLATES[0]!) });
test("asset references: every photo, media item and poster is found once", () => {
  const c = base(); c.photos = c.photos.map((p, i) => (i === 0 ? { ...p, assetId: U(1) } : p));
  c.media = [att({ id: "a", assetId: U(2), posterAssetId: U(3) }), att({ id: "b", assetId: U(2), kind: "audio" })];
  const r = contentAssetRefs(c);
  assert.deepEqual([...r.all].sort(), [U(1), U(2), U(3)].sort());
  assert.deepEqual(r.posters, [U(3)]);
});
test("publish check: media must be ready, owned (visible to the owner) and the right kind", () => {
  const c = base(); c.media = [att({ id: "a", assetId: U(2) })];
  const row = (kind: string, status: string) => [{ id: U(2), kind, status }];
  assert.equal(assetProblem("birthday-wonderland", c, row("video", "ready")), null);
  assert.ok(assetProblem("birthday-wonderland", c, row("video", "pending")));       // not verified yet
  assert.ok(assetProblem("birthday-wonderland", c, row("audio", "ready")));         // wrong kind
  assert.ok(assetProblem("birthday-wonderland", c, []));                            // someone else's, deleted or unknown id is simply absent
  const p = base(); p.photos = p.photos.map((x, i) => (i === 0 ? { ...x, assetId: U(5) } : x));
  assert.ok(assetProblem("birthday-wonderland", p, row("image", "ready")));
  assert.equal(assetProblem("birthday-wonderland", p, [{ id: U(5), kind: "image", status: "ready" }]), null);
});

const reader = (o: { size?: number | null; head?: Uint8Array | null; throws?: "stat" | "head" }): ObjectReader => ({
  stat: async () => { if (o.throws === "stat") throw new Error("x"); return o.size == null ? null : { size: o.size }; },
  head: async () => { if (o.throws === "head") throw new Error("x"); return o.head ?? null; },
});
const row = (over: Partial<AssetRow> = {}): AssetRow => ({ id: U(1), owner_id: U(9), kind: "image", mime: "image/jpeg", bytes: 1000, storage_path: `${U(9)}/${U(1)}.jpg`, status: "pending", ...over });
test("server verification: only an existing object of the declared size and real content becomes ready", async () => {
  assert.deepEqual(await verifyUpload(row(), reader({ size: 1000, head: JPEG })), { ok: true });
  assert.deepEqual(await verifyUpload(row({ status: "ready" }), reader({ size: 1, head: HTML })), { ok: true, already: true });
  const missing = await verifyUpload(row(), reader({ size: null })); assert.equal(missing.ok, false); if (!missing.ok) assert.equal(missing.code, "missing_object");
  const sz = await verifyUpload(row(), reader({ size: 999, head: JPEG })); assert.equal(sz.ok, false); if (!sz.ok) assert.equal(sz.code, "size_mismatch");
  const html = await verifyUpload(row(), reader({ size: 1000, head: HTML })); assert.equal(html.ok, false); if (!html.ok) assert.equal(html.code, "invalid");
  const kind = await verifyUpload(row({ kind: "video", mime: "video/mp4" }), reader({ size: 1000, head: JPEG })); assert.equal(kind.ok, false);
  const down = await verifyUpload(row(), reader({ throws: "stat" })); assert.equal(down.ok, false); if (!down.ok) assert.equal(down.code, "unavailable");
  const down2 = await verifyUpload(row(), reader({ size: 1000, throws: "head" })); assert.equal(down2.ok, false);
});
test("database sentences are mapped to safe text and raw database text is never shown", () => {
  assert.match(mapMediaError({ message: "storage quota exceeded for account" }).message, /storage limit/);
  assert.match(mapMediaError({ message: "media is attached to a gift" }).message, /used in one of your gifts/);
  assert.match(mapMediaError({ message: "media is part of a published gift" }).message, /Unpublish/);
  const raw = mapMediaError({ message: 'relation "public.secret_table" does not exist' }).message;
  assert.ok(!/secret_table|relation/i.test(raw));
});

const tx = (over: Partial<Transaction> = {}): Transaction => ({ id: "abcdef12-0000-4000-8000-000000000000", amount_paise: 17900, currency: "INR", payment_status: "paid", razorpay_payment_id: "pay_TEST123", created_at: "2026-11-02T10:00:00Z", product_id: null, products: null, order_items: [{ product_id: "p1", unit_price_paise: 17900, products: { name: "Birthday Wonderland", kind: "template" } }], entitlements: [], ...over });
test("receipts exist only for genuinely completed payments with a reference and confirmed business details", () => {
  assert.deepEqual(receiptState(tx(), true), { available: true });
  assert.equal((receiptState(tx(), false) as { reason: string }).reason, "business_unconfirmed");
  assert.equal((receiptState(tx({ payment_status: "pending" }), true) as { reason: string }).reason, "not_completed");
  assert.equal((receiptState(tx({ payment_status: "waived", amount_paise: 0 }), true) as { reason: string }).reason, "test_credit");
  assert.equal((receiptState(tx({ razorpay_payment_id: null }), true) as { reason: string }).reason, "no_payment_reference");
  assert.equal((receiptState(tx({ payment_status: "failed" }), true) as { available: boolean }).available, false);
  assert.equal(businessDetails({}), null);
  assert.equal(businessDetails({ BUSINESS_LEGAL_NAME: "X" }), null);
  assert.ok(businessDetails({ BUSINESS_LEGAL_NAME: "X Pvt", BUSINESS_ADDRESS: "1 Road" }));
});
test("receipt HTML escapes everything, invents no invoice number or tax data, and carries the real reference", () => {
  const b = businessDetails({ BUSINESS_LEGAL_NAME: "A <b>&</b> Co", BUSINESS_ADDRESS: "1 Road\nCity" })!;
  const html = receiptHtml(tx({ order_items: [{ product_id: "p", unit_price_paise: 17900, products: { name: "<img src=x onerror=alert(1)>", kind: "template" } }] }), b, "me@example.com");
  assert.ok(!html.includes("<img src=x")); assert.ok(html.includes("&lt;img"));
  assert.ok(!html.includes("<b>&</b>"));
  assert.ok(html.includes(reference(tx().id))); assert.ok(html.includes("pay_TEST123"));
  assert.ok(!/GSTIN|Invoice No|Tax registration/i.test(html));
  assert.match(html, /not a tax invoice/i);
});
test("transaction search and filters work on the customer's own list", () => {
  const list = [tx(), tx({ id: "11111111-0000-4000-8000-000000000000", payment_status: "pending", razorpay_payment_id: null, created_at: "2026-12-01T00:00:00Z", order_items: [{ product_id: "p2", unit_price_paise: 29900, products: { name: "Royal Vows", kind: "template" } }] })];
  assert.equal(filterTransactions(list, {}).length, 2);
  assert.equal(filterTransactions(list, { status: "paid" }).length, 1);
  assert.equal(filterTransactions(list, { q: "royal" }).length, 1);
  assert.equal(filterTransactions(list, { q: "pay_test123" }).length, 1);
  assert.equal(filterTransactions(list, { from: "2026-11-15" }).length, 1);
  assert.equal(filterTransactions(list, { to: "2026-11-02" }).length, 1);
  assert.equal(filterTransactions(list, { q: "nothing-matches" }).length, 0);
});

function mockCloud() {
  const calls: { table: string; op: string; payload?: Record<string, unknown>; filters: unknown[][] }[] = [];
  let inserted: Record<string, unknown> | null = null;
  const NEW = "77777777-7777-4777-8777-777777777777";
  const chain = (table: string) => {
    const st = { table, op: "select", payload: undefined as Record<string, unknown> | undefined, filters: [] as unknown[][] };
    const q: Record<string, unknown> = {};
    q.insert = (p: Record<string, unknown>) => { st.op = "insert"; st.payload = p; inserted = p; return q; };
    q.update = (p: Record<string, unknown>) => { st.op = "update"; st.payload = p; return q; };
    q.eq = (...a: unknown[]) => { st.filters.push(a); return q; };
    q.select = () => q; q.order = () => q; q.limit = () => q; q.in = () => q;
    const done = () => { calls.push({ ...st }); const row = { id: NEW, template_id: "royal-vows", name: String(inserted?.name ?? ""), slug: null, status: "draft", content: inserted?.content ?? {}, expires_at: null, created_at: "t0", updated_at: "t1", published_at: null, client_draft_id: inserted?.client_draft_id ?? null };
      return Promise.resolve(st.op === "update" ? { data: [{ updated_at: "t2" }], error: null } : { data: row, error: null }); };
    q.single = done; q.maybeSingle = done; q.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => done().then(res, rej);
    return q;
  };
  return { db: { from: chain, auth: { getUser: async () => ({ data: { user: { id: U(9) } } }) } } as never, calls, NEW };
}
test("conflict option: keeping the local version creates a NEW cloud draft and never touches the existing cloud gift", async () => {
  const OLD = "55555555-5555-4555-8555-555555555555";
  const meta = TEMPLATES.find((t) => t.id === "royal-vows")!;
  const localId = createDraft(meta.id, cloneSample(meta), "Our wedding")!;
  assert.ok(localId);
  store.set("giat:cloudlink:v1", JSON.stringify({ [localId]: { giftId: OLD, updatedAt: "t-old", photos: {} } }));
  const { db, calls, NEW } = mockCloud();
  const r = await keepLocalAsNewCloudDraft({ db, upload: (async () => {}) as never }, localId);
  assert.equal(r.giftId, NEW);
  const ins = calls.find((c) => c.op === "insert")!;
  assert.match(String(ins.payload?.client_draft_id), /^kl-[a-z0-9]{8,}$/i);
  assert.match(String(ins.payload?.name), /from this device/);
  // The old cloud gift id is never the target of any write.
  for (const c of calls.filter((x) => x.op !== "select")) assert.ok(!c.filters.some((f) => f[0] === "id" && f[1] === OLD), "no write may target the existing cloud gift");
  assert.equal(getLink(localId)?.giftId, NEW);            // later saves go to the new copy
  assert.notEqual(getLink(localId)?.giftId, OLD);
});
