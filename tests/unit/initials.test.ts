import test from "node:test";
import assert from "node:assert/strict";
import { initialsOf } from "../../src/lib/initials";

test("initials come from the display name only", () => {
  assert.equal(initialsOf("Chitra Rao"), "CR");
  assert.equal(initialsOf("  dev   kumar  menon "), "DM");
  assert.equal(initialsOf("Olga"), "O");
});
test("no display name means no initials (never derived from an email)", () => {
  assert.equal(initialsOf(null), null);
  assert.equal(initialsOf(undefined), null);
  assert.equal(initialsOf("   "), null);
});
