/** V6.0.2 content protection: server-side watermark route inputs, private originals, scoped shortcut logic, opaque references. */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { parsePreviewName } from "../../src/lib/protection/names";
import { isBlockedShortcut } from "../../src/lib/protection/guard-logic";
import { watermarkSvg } from "../../src/lib/protection/watermark";
import { safeRef } from "../../src/lib/protection/ref";
import { thumbnailFor } from "../../src/lib/catalog/thumbnails";
import { TEMPLATES } from "../../src/lib/templates/registry";
import { rateLimitedAt, resetGuards } from "../../src/lib/submissions/guard";

const key = (k: string, o: Partial<{ ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }> = {}) => ({ key: k, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...o });

test("only known templates at allowed widths can be requested; traversal and odd names are refused", () => {
  assert.deepEqual(parsePreviewName("royal-vows-800.webp"), { id: "royal-vows", width: 800 });
  for (const bad of ["../royal-vows-800.webp", "royal-vows-800.webp/../x", "royal-vows-801.webp", "royal-vows-800.png", "nope-800.webp", "royal-vows-800.webp%00", "ROYAL-VOWS-800.webp", "..%2f..%2fetc%2fpasswd", "royal-vows-800.webp.php", "", "-800.webp", "royal--vows-800.webp", "royal-vows/800.webp"]) assert.equal(parsePreviewName(bad), null, bad);
});

test("original template art is private: no thumbnails or preview screenshots remain under public/", () => {
  assert.equal(existsSync("public/thumbnails"), false);
  assert.equal(existsSync("public/previews"), false);
  for (const t of TEMPLATES) for (const w of [480, 800, 1200]) assert.ok(existsSync(`protected-assets/thumbnails/${t.id}-${w}.webp`), `${t.id}-${w}`);
  assert.equal(readdirSync("protected-assets/previews").length > 0, true);
});

test("every storefront thumbnail URL goes through the watermark route", () => {
  for (const t of TEMPLATES) { const th = thumbnailFor(t.id); assert.match(th.src, /^\/api\/preview-image\//); assert.doesNotMatch(th.srcSet, /\/thumbnails\//); }
});

test("watermark SVG scales with the image and carries only the brand label", () => {
  const small = watermarkSvg(480, 360).toString(), big = watermarkSvg(1200, 900).toString();
  assert.match(small, /TAP FOR SURPRISE/); assert.match(big, /rotate\(-24\)/);
  const fs = (s: string) => Number(/font-size="(\d+)"/.exec(s)?.[1]);
  assert.ok(fs(big) > fs(small));
  assert.equal(/<script|onload|href=/i.test(big), false);
  assert.equal(watermarkSvg(800, 600, "A & <b>").toString().includes("<b>"), false, "label is escaped");
});

test("account reference is opaque: stable, not the id, no email", () => {
  const id = "11111111-2222-3333-4444-555555555555";
  const r = safeRef(id);
  assert.match(r, /^TFS-[0-9A-F]{8}$/); assert.equal(r, safeRef(id)); assert.notEqual(r, safeRef("11111111-2222-3333-4444-555555555556"));
  assert.equal(r.toLowerCase().includes("1111"), false);
});

test("shortcut deterrence covers exactly the requested keys and leaves normal typing alone", () => {
  for (const k of ["s", "u", "p"]) { assert.equal(isBlockedShortcut(key(k, { ctrlKey: true })), true, k); assert.equal(isBlockedShortcut(key(k.toUpperCase(), { metaKey: true })), true, k); }
  assert.equal(isBlockedShortcut(key("F12")), true);
  assert.equal(isBlockedShortcut(key("I", { ctrlKey: true, shiftKey: true })), true);
  assert.equal(isBlockedShortcut(key("i", { metaKey: true, altKey: true })), true);
  for (const k of ["a", "c", "v", "f", "Tab", "Enter", "ArrowDown", "F5", "s", "u", "p"]) assert.equal(isBlockedShortcut(key(k)), false, k);
  assert.equal(isBlockedShortcut(key("c", { ctrlKey: true })), false, "copy is not blocked");
  assert.equal(isBlockedShortcut(key("f", { ctrlKey: true })), false, "find is not blocked");
  assert.equal(isBlockedShortcut(key("p", { ctrlKey: true, shiftKey: true })), false);
});

test("download limit helper: the 21st receipt request in a window is refused", () => {
  resetGuards();
  const r = Array.from({ length: 21 }, () => rateLimitedAt("dl:receipt:u1", 20));
  assert.deepEqual([r.slice(0, 20).every((x) => !x), r[20]], [true, true]);
  assert.equal(rateLimitedAt("dl:receipt:u2", 20), false, "another account is unaffected");
});

test("the receipt route checks authentication and the limit before reading data, and logs no email", () => {
  const t = readFileSync("src/app/api/orders/[id]/receipt/route.ts", "utf8");
  assert.ok(t.indexOf("unauthenticated") < t.indexOf("download_limit") && t.indexOf("download_limit") < t.indexOf('from("orders")'));
  assert.match(t, /safeRef\(who\.user\.id\)/);
  assert.doesNotMatch(t, /console\.[a-z]+\([^)]*email/);
});

test("guards are scoped: nothing global disables the context menu, selection or forms", () => {
  const g = readFileSync("src/components/protection/ProtectionGuard.tsx", "utf8");
  assert.match(g, /inProtectedArea\(e\.target\)/); assert.match(g, /data-protect-keys/); assert.match(g, /isEditable/);
  const css = readFileSync("src/app/globals.css", "utf8");
  assert.doesNotMatch(css, /^\s*(html|body|\*)\s*\{[^}]*user-select:\s*none/m);
});

test("no storage credentials or service keys are referenced by the protection code", () => {
  for (const f of ["src/lib/protection/watermark.ts", "src/lib/protection/ref.ts", "src/app/api/preview-image/[name]/route.ts", "src/components/protection/PreviewWatermark.tsx"]) assert.doesNotMatch(readFileSync(f, "utf8"), /SERVICE_ROLE|service_role|SECRET|NEXT_PUBLIC_[A-Z_]*KEY/);
});
