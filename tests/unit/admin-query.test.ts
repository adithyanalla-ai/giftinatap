import { test } from "node:test";
import assert from "node:assert/strict";
import { istDayStart, istRange, parsePage, rangeFor, likeEscape, oneOf, fmtIST, PAGE_SIZE } from "../../src/lib/server/admin-query";

test("IST day boundaries: midnight in India is 18:30 UTC the day before", () => {
  assert.equal(istDayStart("2026-12-01"), "2026-11-30T18:30:00.000Z");
  assert.equal(istDayStart("2026-03-01"), "2026-02-28T18:30:00.000Z");
});
test("invalid or impossible dates are rejected, never passed to the database", () => {
  for (const bad of ["", "2026-13-01", "2026-02-30", "26-01-01", "2026-1-1", "2026-01-01T00:00", "'; drop table gifts;--"]) assert.equal(istDayStart(bad), null, bad);
});
test("an inclusive IST range covers the whole last day and nothing of the next", () => {
  const r = istRange("2026-12-01", "2026-12-01");
  assert.equal(r.gte, "2026-11-30T18:30:00.000Z"); assert.equal(r.lt, "2026-12-01T18:30:00.000Z");
  assert.equal(Date.parse(r.lt!) - Date.parse(r.gte!), 86_400_000);
  assert.deepEqual(istRange("", "nonsense"), { gte: null, lt: null });
});
test("page numbers are clamped and ranges are exactly one page wide", () => {
  assert.equal(parsePage({}), 1); assert.equal(parsePage({ page: "0" }), 1); assert.equal(parsePage({ page: "-5" }), 1);
  assert.equal(parsePage({ page: "abc" }), 1); assert.equal(parsePage({ page: "99999999" }), 10_000); assert.equal(parsePage({ page: ["3", "9"] }), 3);
  assert.deepEqual(rangeFor(1), [0, PAGE_SIZE - 1]); const [a, b] = rangeFor(4); assert.equal(b - a + 1, PAGE_SIZE); assert.equal(a, 3 * PAGE_SIZE);
});
test("filters only accept known values; search text is escaped and bounded", () => {
  assert.equal(oneOf("paid", ["pending", "paid"] as const), "paid"); assert.equal(oneOf("drop", ["pending", "paid"] as const), "");
  assert.equal(likeEscape("100%_a\\b"), "100\\%\\_a\\\\b"); assert.equal(likeEscape("x".repeat(500)).length, 80);
});
test("display uses India Standard Time regardless of the server's timezone", () => {
  const out = fmtIST("2026-12-27T15:30:00.000Z");   // 21:00 in India
  assert.match(out, /27 Dec 2026/); assert.match(out, /9:00\s?pm IST$/i); assert.equal(fmtIST(null), "—"); assert.equal(fmtIST("not a date"), "—");
});
