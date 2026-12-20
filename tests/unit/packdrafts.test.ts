import test from "node:test";
import assert from "node:assert/strict";

const store = new Map<string, string>();
(globalThis as unknown as { window: unknown }).window = { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k), key: (i: number) => [...store.keys()][i] ?? null, get length() { return store.size; } } };

test("pack drafts: exactly three slots, resumed not duplicated, independent gift drafts, ready logic, deletion", async () => {
  const P = await import("../../src/lib/storage/packs");
  const D = await import("../../src/lib/storage/drafts");
  const { getTemplate, cloneSample } = await import("../../src/lib/templates/registry");
  const a = P.createPackDraft("wedding-story-pack")!;
  assert.equal(a.slots.length, 3);
  assert.deepEqual(a.slots.map((s) => s.templateId), ["sacred-beginnings", "little-memories", "under-the-stars"]);
  assert.ok(a.slots.every((s) => s.draftId === null));
  const b = P.createPackDraft("wedding-story-pack")!; assert.equal(b.id, a.id, "opening the same pack again resumes it");
  assert.equal(P.listPackDrafts().length, 1);
  assert.equal(P.createPackDraft("not-a-pack"), null);
  assert.equal(P.packProgress(a).ready, 0);

  // independent slots
  const m = getTemplate("sacred-beginnings")!;
  const sample = cloneSample(m);
  const id0 = D.createDraft("sacred-beginnings", sample)!; P.linkPackSlot(a.id, 0, id0);
  assert.equal(P.slotStatus(P.getPackDraft(a.id)!.slots[0]), "in-progress", "untouched sample content is not 'ready'");
  D.saveDraftContent(id0, { ...sample, recipientName: "Zoya", senderName: "Imran", extras: { ...sample.extras } });
  const slot0 = P.getPackDraft(a.id)!.slots[0];
  assert.equal(P.slotStatus(slot0), "ready");
  assert.equal(P.slotStatus(P.getPackDraft(a.id)!.slots[1]), "not-started");
  assert.equal(P.packProgress(P.getPackDraft(a.id)!).ready, 1);

  // apply names never overwrites silently
  const id1 = D.createDraft("little-memories", cloneSample(getTemplate("little-memories")!))!; P.linkPackSlot(a.id, 1, id1);
  const pd = P.getPackDraft(a.id)!;
  assert.deepEqual(P.slotsWithDifferentNames(pd, "Nina", "Omar"), [0]);
  const r = P.applyNamesToSlots(pd, "Nina", "Omar", false);
  assert.equal(r.skipped, 1); assert.equal(D.getDraft(id0)!.content.recipientName, "Zoya"); assert.equal(D.getDraft(id1)!.content.recipientName, "Nina");
  P.applyNamesToSlots(P.getPackDraft(a.id)!, "Nina", "Omar", true); assert.equal(D.getDraft(id0)!.content.recipientName, "Nina");

  // archive + a second explicit draft of the same pack, then delete removes slot drafts too
  P.setPackStatus(a.id, "archived"); assert.equal(P.activePackDraftFor("wedding-story-pack"), null);
  const c = P.createPackDraft("wedding-story-pack")!; assert.notEqual(c.id, a.id);
  await P.deletePackDraft(a.id);
  assert.equal(P.getPackDraft(a.id), null); assert.equal(D.getDraft(id0), null); assert.equal(D.getDraft(id1), null); assert.ok(P.getPackDraft(c.id));
});
