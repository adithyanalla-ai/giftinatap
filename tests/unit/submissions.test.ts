import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { validateSubmission, resolveProduct } from "../../src/lib/submissions/model";
import { buildPayload, deliverToFormspree, DEFAULT_FORMSPREE_ENDPOINT, formspreeEndpoint } from "../../src/lib/submissions/formspree";
import { rateLimited, resetGuards, previousResult, remember, RATE } from "../../src/lib/submissions/guard";
import { POST } from "../../src/app/api/submissions/route";

const good = { type: "pack-enquiry", name: "Asha", email: "asha@example.com", message: "Hello", packId: "wedding-story-pack", sourcePage: "/packs/wedding-story-pack", privacyAck: true, requestKey: "abcdefgh12345678" };
const res = (status: number, body: unknown = { ok: true }) => new Response(JSON.stringify(body), { status });
const G = globalThis as { __giatSubmissionHook?: { fetchImpl?: typeof fetch; timeoutMs?: number } };
const post = (body: unknown, ip = "1.1.1.1") => POST(new Request("http://x/api/submissions", { method: "POST", headers: { "x-forwarded-for": ip, "content-type": "application/json" }, body: JSON.stringify(body) }));
beforeEach(() => { resetGuards(); G.__giatSubmissionHook = undefined; });

test("validation: required fields, email, phone, limits, unknown product and consent", () => {
  assert.ok(validateSubmission(good).ok);
  const bad = validateSubmission({ ...good, name: "", email: "nope", phone: "abc", privacyAck: false, packId: "zzz", message: "x".repeat(1600) });
  assert.equal(bad.ok, false);
  if (!bad.ok) for (const k of ["name", "email", "phone", "privacyAck", "packId", "message"]) assert.ok(k in bad.errors, k);
  assert.equal(validateSubmission({ ...good, type: "publish-interest", message: "" }).ok, true, "message optional for publish interest");
  assert.equal(validateSubmission({ ...good, type: "contact", message: "" }).ok, false);
  assert.equal(validateSubmission({ ...good, sourcePage: "https://evil.example" }).ok, false);
});
test("the server resolves product name and price from the catalog, ignoring client prices", () => {
  const v = validateSubmission({ ...good, price: 1, pricePaise: 1, productName: "Free" });
  assert.ok(v.ok);
  if (v.ok) { const p = resolveProduct(v.value); assert.equal(p.productName, "The Wedding Story Pack"); assert.equal(p.pricePaise, 59900); assert.equal(p.priceLabel, "₹599"); assert.equal("price" in v.value, false); }
});
test("payload never carries gift content, draft data or secrets", () => {
  const v = validateSubmission({ ...good, letter: "Dear love...", photos: ["x"], content: { message: "secret" } }); assert.ok(v.ok);
  if (v.ok) { const pl = buildPayload("id1", v.value, resolveProduct(v.value), "t"); const s = JSON.stringify(pl); assert.ok(!/Dear love|secret|photos|letter/.test(s)); assert.equal(pl.configuredPrice, "₹599"); }
});
test("formspree adapter: accepted, rejected, rate limited, provider error, network, timeout", async () => {
  const mk = (f: typeof fetch) => deliverToFormspree({ a: "b" }, { fetchImpl: f, endpoint: "http://x", timeoutMs: 50 });
  assert.equal((await mk(async () => res(200))).status, "accepted");
  assert.equal((await mk(async () => res(200, { ok: false }))).status, "provider_error");
  assert.equal((await mk(async () => res(422))).status, "invalid");
  assert.equal((await mk(async () => res(429))).status, "rate_limited");
  assert.equal((await mk(async () => res(500))).status, "provider_error");
  assert.equal((await mk(async () => { throw new TypeError("fetch failed"); })).status, "network");
  assert.equal((await mk((_u, init) => new Promise((_r, rej) => init?.signal?.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" })))))).status, "timeout");
});
test("endpoint: owner form by default, FORMSPREE_ENDPOINT overrides", () => {
  delete process.env.FORMSPREE_ENDPOINT; assert.equal(formspreeEndpoint(), DEFAULT_FORMSPREE_ENDPOINT); assert.equal(DEFAULT_FORMSPREE_ENDPOINT, "https://formspree.io/f/xljnpgjg");
  process.env.FORMSPREE_ENDPOINT = "http://mock/f/x"; assert.equal(formspreeEndpoint(), "http://mock/f/x"); delete process.env.FORMSPREE_ENDPOINT;
});
test("rate limiter and duplicate memory", () => {
  const max = RATE.max;
  for (let i = 0; i < max; i++) assert.equal(rateLimited("ip"), false);
  assert.equal(rateLimited("ip"), true);
  assert.equal(rateLimited("other"), false);
  assert.equal(rateLimited("ip", Date.now() + RATE.windowMs + 1), false, "window expires");
  remember("k", { ok: true }); assert.deepEqual(previousResult("k"), { ok: true }); assert.equal(previousResult("k", Date.now() + 16 * 60_000), undefined);
});
test("route: success only after an accepted provider response; duplicates deliver once", async () => {
  let calls = 0; G.__giatSubmissionHook = { fetchImpl: async () => { calls++; return res(200); } };
  const a = await post(good); assert.equal(a.status, 200); assert.equal((await a.json()).ok, true);
  const b = await post(good); assert.equal(b.status, 200); assert.equal(calls, 1, "same request key never delivers twice");
});
test("route: provider failures are never reported as success", async () => {
  for (const [status, code, http] of [[500, "unavailable", 502], [422, "provider_rejected", 422], [429, "provider_rate_limited", 429]] as const) {
    G.__giatSubmissionHook = { fetchImpl: async () => res(status) };
    const r = await post({ ...good, requestKey: "k" + status + "xxxxxxxxx" }); const j = await r.json();
    assert.equal(r.status, http); assert.equal(j.ok, false); assert.equal(j.code, code);
  }
  G.__giatSubmissionHook = { fetchImpl: () => new Promise((_r, rej) => setTimeout(() => rej(Object.assign(new Error("a"), { name: "AbortError" })), 20)), timeoutMs: 10 };
  const t = await post({ ...good, requestKey: "timeoutkey1234" }); const j = await t.json();
  assert.equal(t.status, 504); assert.equal(j.code, "uncertain"); assert.equal(j.ok, false);
});
test("route: honeypot delivers nothing; invalid payload is 422; own rate limit is 429", async () => {
  let calls = 0; G.__giatSubmissionHook = { fetchImpl: async () => { calls++; return res(200); } };
  const h = await post({ ...good, website: "http://spam" }); assert.equal(h.status, 200); assert.equal(calls, 0);
  assert.equal((await post({ ...good, email: "bad", requestKey: "invalidkey1234" })).status, 422);
  resetGuards(); let last = 0;
  for (let i = 0; i < RATE.max + 1; i++) last = (await post({ ...good, requestKey: `ratekey${i}abcdef` }, "9.9.9.9")).status;
  assert.equal(last, 429);
});
