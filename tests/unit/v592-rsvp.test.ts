import { test } from "node:test";
import assert from "node:assert/strict";
import { validateRsvp, rsvpDedupeKey } from "../../src/lib/server/rsvp";

const ok = (name: string, extra = {}) => validateRsvp({ name, attending: "yes", guests: 2, ...extra });

test("Hindi, Telugu and mixed-script names are accepted and preserved exactly", () => {
  for (const n of ["आदित्य रेड्डी", "శ్రీనివాస్ రెడ్డి", "Priya प्रिया ప్రియ", "क्‍ष्‍मा", "అమ్మాయి‌ గారు"]) {
    const r = ok(n); assert.ok(r.ok, n); if (r.ok) assert.equal(r.value.name, n.replace(/\s+/g, " ").trim());
  }
});
test("length is counted in characters: 60 accepted, 61 refused, 1 refused", () => {
  assert.ok(ok("అ".repeat(60)).ok); assert.ok(!ok("అ".repeat(61)).ok); assert.ok(!ok("A").ok);
});
test("markup, control characters and bad guest counts are refused", () => {
  for (const n of ["<b>x</b>", "ab\u0000cd", "ab\u007fcd"]) assert.ok(!ok(n).ok, n);
  for (const g of [0, 11, 1.5, "2", null, NaN]) assert.ok(!ok("Asha", { guests: g }).ok, String(g));
  assert.ok(!ok("Asha", { attending: "yes please" }).ok);
});
test("the duplicate key ignores case, spacing and Unicode compatibility forms, but not different people", () => {
  assert.equal(rsvpDedupeKey("Asha  Rao"), rsvpDedupeKey(" asha rao "));
  assert.equal(rsvpDedupeKey("ＡＳＨＡ"), rsvpDedupeKey("asha"));
  assert.notEqual(rsvpDedupeKey("Asha Rao"), rsvpDedupeKey("Asha Rai"));
  assert.notEqual(rsvpDedupeKey("శ్రీనివాస్"), rsvpDedupeKey("శ్రీనివాస"));
});
