import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPayload, analyticsActive, EVENTS } from "../../src/lib/analytics";

test("only the specified events can be recorded", () => { assert.equal(buildPayload("payment_completed"), null); assert.ok(EVENTS.every((e) => buildPayload(e))); });
test("allowed properties pass; everything else is dropped", () => {
  const p = buildPayload("product_view", { template: "royal-vows", surface: "home", message: "Happy birthday Asha", recipientName: "Asha", photo: "data:image/png;base64,AAAA" });
  assert.deepEqual(p?.props, { template: "royal-vows", surface: "home" });
});
test("addresses, long tokens and long strings are dropped even in allowed properties", () => {
  const p = buildPayload("gift_preview", { template: "a@b.com", pack: "x".repeat(60), step: "AbCdEfGhIjKlMnOpQrStUvWxYz012345", surface: "ok-value" });
  assert.deepEqual(p?.props, { surface: "ok-value" });
});
test("nothing is active without the flag, an https endpoint AND consent", () => {
  assert.equal(analyticsActive({}, "granted"), false);
  assert.equal(analyticsActive({ enabled: "true", endpoint: "http://x.example" }, "granted"), false);
  assert.equal(analyticsActive({ enabled: "true", endpoint: "https://x.example/e" }, null), false);
  assert.equal(analyticsActive({ enabled: "true", endpoint: "https://x.example/e" }, "denied"), false);
  assert.equal(analyticsActive({ enabled: "true", endpoint: "https://x.example/e" }, "granted"), true);
});
