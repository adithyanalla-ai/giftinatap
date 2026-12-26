import test from "node:test";
import assert from "node:assert/strict";

const store = new Map<string, string>();
(globalThis as unknown as { window: unknown }).window = { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k), key: (i: number) => [...store.keys()][i] ?? null, get length() { return store.size; }, clear: () => store.clear() } };

import { claimDraft, createDraft, getDraft, listDrafts, listGuestDrafts, renameDraft, saveDraftContent } from "../../src/lib/storage/drafts";
import { createPackDraft, deletePackDraft, getPackDraft, listPackDrafts } from "../../src/lib/storage/packs";
import { getViewer, isClaimable, isMine, setViewer } from "../../src/lib/storage/owner";
import { importAllLocalDrafts } from "../../src/lib/cloud/sync";
import { TEMPLATES, cloneSample } from "../../src/lib/templates/registry";
import { PACKS } from "../../src/lib/catalog/packs";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const tpl = TEMPLATES[0]!;
const make = (name: string) => createDraft(tpl.id, cloneSample(tpl), name)!;
const reset = () => { store.clear(); setViewer(null); };

test("viewer scoping: unknown shows nothing; guest, account A and account B each see only their own drafts", () => {
  reset();
  const g = make("guest gift");
  setViewer(undefined);
  assert.deepEqual(listDrafts(), []);                   // session still loading: nothing private is shown
  assert.equal(getDraft(g), null);
  setViewer(A);
  assert.deepEqual(listDrafts(), []);                   // a signed-in customer never inherits guest drafts automatically
  const a = make("A gift");
  setViewer(B);
  assert.deepEqual(listDrafts(), []);                   // account B on the same browser cannot see A's draft
  assert.equal(getDraft(a), null);
  const b = make("B gift");
  setViewer(A);
  assert.deepEqual(listDrafts().map((m) => m.id), [a]);
  setViewer(null);
  assert.deepEqual(listDrafts().map((m) => m.id), [g]); // guest sees only guest drafts
  assert.ok(b);
});

test("account switching never deletes anyone's unsaved work: it is preserved under its owner and returns on sign-in", () => {
  reset();
  setViewer(A); const a = make("A keeps this"); saveDraftContent(a, cloneSample(tpl));
  setViewer(B); assert.equal(renameDraft(a, "hijack"), false);   // B cannot touch A's draft
  setViewer(null); assert.equal(renameDraft(a, "hijack"), false);
  setViewer(A);
  assert.equal(listDrafts().find((m) => m.id === a)?.name, "A keeps this");
  assert.ok(getDraft(a));
});

test("guest drafts reach an account only through an explicit claim", () => {
  reset();
  const g = make("started as guest");
  setViewer(A);
  assert.deepEqual(listGuestDrafts().map((m) => m.id), [g]);       // offered, not imported
  assert.equal(listDrafts().length, 0);
  const opened = getDraft(g);
  assert.equal(opened?.claimable, true);                           // can be opened by link, flagged for the confirmation prompt
  assert.equal(isClaimable(null), true);
  assert.equal(claimDraft(g), true);
  assert.deepEqual(listDrafts().map((m) => m.id), [g]);
  assert.equal(listGuestDrafts().length, 0);
  setViewer(B);
  assert.equal(claimDraft(g), false);                              // an owned draft can never be claimed by someone else
  assert.equal(getDraft(g), null);
});

test("claiming requires a signed-in viewer", () => {
  reset();
  const g = make("guest");
  setViewer(null);
  assert.equal(claimDraft(g), false);
  assert.deepEqual(listGuestDrafts(), []);
  assert.equal(getViewer(), null);
  assert.equal(isMine(undefined), true);
  assert.equal(isMine(A), false);
});

test("pack drafts are scoped too, and one customer cannot modify or delete another's", async () => {
  reset();
  const pack = PACKS[0]!;
  setViewer(A);
  const p = createPackDraft(pack.id)!;
  assert.ok(p);
  setViewer(B);
  assert.deepEqual(listPackDrafts(), []);
  assert.equal(getPackDraft(p.id), null);
  await deletePackDraft(p.id);
  setViewer(A);
  assert.equal(getPackDraft(p.id)?.id, p.id);                      // still there
  setViewer(null);
  assert.deepEqual(listPackDrafts(), []);
});

test("importing drafts needs explicit ids and only moves the ones chosen", async () => {
  reset();
  const keep = make("not chosen"); const pick = make("chosen");
  setViewer(A);
  const calls: string[] = [];
  const db = { from: (t: string) => { calls.push(t); const q: Record<string, unknown> = {}; for (const k of ["insert", "update", "eq", "select", "order", "limit", "in"]) q[k] = () => q; q.single = q.maybeSingle = () => Promise.resolve({ data: null, error: { message: "stub" } }); q.then = (r: (v: unknown) => unknown) => Promise.resolve({ data: null, error: { message: "stub" } }).then(r); return q; }, auth: { getUser: async () => ({ data: { user: { id: A } } }) } } as never;
  await importAllLocalDrafts({ db, upload: (async () => {}) as never }, [pick]);
  assert.deepEqual(listDrafts().map((m) => m.id), [pick]);          // only the chosen one joined the account
  assert.deepEqual(listGuestDrafts().map((m) => m.id), [keep]);     // the other stays a guest draft
  await importAllLocalDrafts({ db, upload: (async () => {}) as never }, ["does-not-exist"]);
  assert.equal(listDrafts().length, 1);
});
