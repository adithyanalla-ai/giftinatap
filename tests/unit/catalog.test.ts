import test from "node:test";
import assert from "node:assert/strict";
import { TEMPLATE_PRICE_PAISE, MIN_GIFT_PAISE } from "../../src/lib/catalog/prices";
import { PACKS, getPack, packValuePaise, packSavingsPaise, packSavingsPercent } from "../../src/lib/catalog/packs";
import { TEMPLATES, getTemplate } from "../../src/lib/templates/registry";
import { quoteForProduct, displayPricePaise, formatInr } from "../../src/lib/pricing";
import { existsSync } from "node:fs";

const APPROVED: Record<string, number> = {
  "birthday-wonderland": 179, "royal-vows": 299, "sacred-beginnings": 349, "secret-celebration": 149, "under-the-stars": 199, "little-memories": 199,
  "will-you-be-mine": 179, "my-favourite-human": 179, "partners-in-crime": 149, "sorry-my-favourite-person": 149, "reasons-youre-special": 149, "little-birthday-surprise": 149,
};
test("individual prices match the approved table, in integer paise, none below ₹149", () => {
  assert.equal(TEMPLATES.length, 12);
  for (const t of TEMPLATES) {
    const p = TEMPLATE_PRICE_PAISE[t.id];
    assert.equal(p, (APPROVED[t.id] ?? 0) * 100, t.id);
    assert.ok(Number.isInteger(p) && p >= MIN_GIFT_PAISE);
    assert.equal(displayPricePaise(t.id), p);
  }
});
test("every template has a thumbnail whose files exist", () => {
  for (const t of TEMPLATES) {
    assert.match(t.thumbnail.src, new RegExp(`/api/preview-image/${t.id}-800\\.webp`));
    for (const w of [480, 800, 1200]) assert.ok(existsSync(`protected-assets/thumbnails/${t.id}-${w}.webp`), `${t.id} ${w}`);
    assert.ok(t.thumbnail.alt.length > 20);
  }
});
const EXPECT = [
  ["birthday-love-pack", ["little-birthday-surprise", "my-favourite-human", "little-memories"], 527, 399, 128],
  ["forever-us-pack", ["will-you-be-mine", "under-the-stars", "my-favourite-human"], 557, 429, 128],
  ["bestie-diaries-pack", ["partners-in-crime", "little-memories", "reasons-youre-special"], 497, 379, 118],
  ["ultimate-celebration-pack", ["birthday-wonderland", "secret-celebration", "little-birthday-surprise"], 477, 379, 98],
  ["from-my-heart-pack", ["sorry-my-favourite-person", "reasons-youre-special", "my-favourite-human"], 477, 379, 98],
  ["wedding-story-pack", ["sacred-beginnings", "little-memories", "under-the-stars"], 747, 599, 148],
] as const;
test("six packs: membership, price, computed value and savings match the approved configuration", () => {
  assert.equal(PACKS.length, 6);
  for (const row of EXPECT) {
    const [id, members, value, price, saving] = row;
    const p = getPack(id)!;
    assert.ok(p, id);
    assert.deepEqual([...p.templateIds], members);
    assert.equal(new Set(p.templateIds).size, 3);
    for (const m of p.templateIds) assert.ok(getTemplate(m), m);
    assert.equal(packValuePaise(p), value * 100);
    assert.equal(p.pricePaise, price * 100);
    assert.equal(packSavingsPaise(p), saving * 100);
    assert.ok(p.pricePaise < packValuePaise(p));
    assert.equal(packSavingsPercent(p), Math.round((saving * 100) / value));
  }
});
test("product quotes: pack is one payment; unknown or disabled packs have no quote", () => {
  const q = quoteForProduct({ type: "pack", id: "wedding-story-pack" })!;
  assert.equal(q.totalPaise, 59900); assert.equal(q.valuePaise, 74700); assert.equal(q.savingsPaise, 14800); assert.equal(q.includedTemplateIds.length, 3);
  assert.equal(quoteForProduct({ type: "pack", id: "nope" }), null);
  assert.equal(quoteForProduct({ type: "gift", id: "royal-vows" })!.totalPaise, 29900);
  assert.equal(formatInr(59900), "₹599");
});
test("disabled packs have no quote and are excluded from availability", async () => {
  const { PACKS, availablePacks } = await import("../../src/lib/catalog/packs");
  const p = PACKS[0]!; const orig = p.availability; p.availability = "disabled";
  assert.equal(quoteForProduct({ type: "pack", id: p.id }), null);
  assert.ok(!availablePacks().some((x) => x.id === p.id));
  p.availability = orig;
});
