import { test } from "node:test";
import assert from "node:assert/strict";
const store = new Map<string, string>();
(globalThis as unknown as { window: unknown }).window = { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) } };
import { authRedirectBase, safeNext } from "../../src/lib/supabase/redirect";
import { createDraft, getDraft, listDrafts, listGuestDrafts } from "../../src/lib/storage/drafts";
import { claimPackDraft, createPackDraft, getPackDraft, linkPackSlot, listGuestPackDrafts, listPackDrafts } from "../../src/lib/storage/packs";
import { setViewer } from "../../src/lib/storage/owner";
import { cloneSample, getTemplate } from "../../src/lib/templates/registry";
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const CANON = "https://tapforsurprise.com";
test("production deployment always uses the canonical origin, even from a temporary or alias address", () => {
  assert.equal(authRedirectBase("https://giftinatap-abc123.vercel.app", CANON, "production"), CANON);
  assert.equal(authRedirectBase("https://www.tapforsurprise.com", CANON, "production"), CANON);
  assert.equal(authRedirectBase(CANON, `${CANON}/`, "production"), CANON);
});
test("preview deployments keep their own origin so Preview testing still works", () => {
  assert.equal(authRedirectBase("https://giftinatap-git-x.vercel.app", CANON, "preview"), "https://giftinatap-git-x.vercel.app");
});
test("local development keeps the local origin", () => {
  assert.equal(authRedirectBase("http://localhost:3000", CANON, "development"), "http://localhost:3000");
  assert.equal(authRedirectBase("http://localhost:3000", CANON, undefined), "http://localhost:3000");
});
test("an unset, malformed, non-https or credentialed canonical URL is ignored (never trusted)", () => {
  for (const bad of [undefined, "", "not a url", "http://tapforsurprise.com", "https://user:pw@tapforsurprise.com", "javascript:alert(1)"]) assert.equal(authRedirectBase("https://x.vercel.app", bad, "production"), "https://x.vercel.app", String(bad));
});
test("a canonical value with a path is reduced to its origin", () => {
  assert.equal(authRedirectBase("https://x.vercel.app", "https://tapforsurprise.com/some/path?x=1", "production"), CANON);
});
test("post-login redirects stay same-site (no open redirect)", () => {
  for (const bad of ["//evil.com", "https://evil.com", "/\\evil.com", "javascript:alert(1)", "/a\nb", "http://tapforsurprise.com@evil.com"]) assert.equal(safeNext(bad, "/account/overview"), "/account/overview", bad);
  assert.equal(safeNext("/gifts?tab=drafts", "/x"), "/gifts?tab=drafts");
});

test("guest pack claim: only the signed-in customer, only chosen packs, gift drafts move with it, nothing is deleted, claiming twice is harmless", () => {
  store.clear(); setViewer(null);
  const pack = createPackDraft("wedding-story-pack")!;
  const tpl = getTemplate("sacred-beginnings")!;
  const d0 = createDraft("sacred-beginnings", cloneSample(tpl), "Guest slot")!;
  linkPackSlot(pack.id, 0, d0);
  const other = createPackDraft("birthday-love-pack")!;           // a second guest pack the customer will NOT choose
  assert.deepEqual(listGuestPackDrafts(), [], "a guest is not offered a claim (nobody to claim for)");
  setViewer(A);
  assert.equal(listPackDrafts().length, 0, "a signed-in customer never inherits guest packs automatically");
  assert.deepEqual(listGuestPackDrafts().map((p) => p.id).sort(), [other.id, pack.id].sort());
  const r = claimPackDraft(pack.id);
  assert.deepEqual(r, { claimed: true, gifts: 1 });
  assert.equal(getPackDraft(pack.id)!.owner, A);
  assert.equal(getDraft(d0)!.meta.owner, A, "the gift draft inside the pack moved with it");
  assert.equal(getPackDraft(other.id), null, "the unchosen pack was not claimed");
  assert.deepEqual(listGuestPackDrafts().map((p) => p.id), [other.id], "the unchosen guest pack is still offered, untouched");
  assert.deepEqual(claimPackDraft(pack.id), { claimed: false, gifts: 0 }, "claiming an already claimed pack changes nothing");
  setViewer(B);
  assert.equal(listPackDrafts().length, 0, "another account on the same browser cannot see A's claimed pack");
  assert.equal(getPackDraft(pack.id), null);
  assert.deepEqual(claimPackDraft(pack.id), { claimed: false, gifts: 0 }, "account B cannot claim account A's pack");
  assert.equal(listDrafts().length, 0);
  assert.equal(listGuestDrafts().length, 0, "the gift draft owned by A is not offered to B");
  setViewer(A);
  assert.equal(listPackDrafts().length, 1, "A still has the pack after B signed in and out");
});
test("claiming does not touch a gift draft in the pack that belongs to another account", () => {
  store.clear(); setViewer(B);
  const foreign = createDraft("sacred-beginnings", cloneSample(getTemplate("sacred-beginnings")!), "B's own")!;
  setViewer(null);
  const pack = createPackDraft("wedding-story-pack")!; linkPackSlot(pack.id, 0, foreign);
  setViewer(A);
  assert.deepEqual(claimPackDraft(pack.id), { claimed: true, gifts: 0 }, "A claims the pack but not B's gift draft");
  setViewer(B);
  assert.ok(getDraft(foreign), "B's draft is still B's");
});
