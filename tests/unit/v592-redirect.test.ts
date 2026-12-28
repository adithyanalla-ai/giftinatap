import { test } from "node:test";
import assert from "node:assert/strict";
import { safeNext } from "../../src/lib/supabase/redirect";

test("safeNext refuses every open-redirect form and keeps same-site paths", () => {
  const bad = ["https://evil.example", "//evil.example", "/\\evil.example", "\\\\evil.example", "javascript:alert(1)", "data:text/html,x", "http:evil.example", " //evil.example", "/\t/evil.example", "/\n/evil.example", "", null, undefined];
  for (const b of bad) { const r = safeNext(b as string | null | undefined, "/account"); assert.ok(r.startsWith("/") && !r.startsWith("//") && !r.includes("\\") && !/^\/[\t\n\r]/.test(r), `${JSON.stringify(b)} -> ${r}`); }
  for (const b of bad.slice(0, 10)) assert.equal(safeNext(b as string, "/account"), "/account", `${JSON.stringify(b)} must fall back`);
  // an encoded slash stays a path on this host; it cannot change the host
  assert.equal(new URL(safeNext("/%2F%2Fevil.example", "/account"), "https://tapforsurprise.com").host, "tapforsurprise.com");
  assert.equal(safeNext("/create/royal-vows?d=abc", "/account"), "/create/royal-vows?d=abc");
});
