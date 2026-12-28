import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/** Every environment variable the application reads must be documented in .env.example (or be one Vercel sets automatically). */
const AUTOMATIC = new Set(["NODE_ENV", "VERCEL_ENV", "NEXT_PUBLIC_VERCEL_ENV", "VERCEL_URL", "VERCEL_PROJECT_PRODUCTION_URL", "NEXT_RUNTIME", "CI", "PORT"]);
function walk(d: string, out: string[] = []) { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p, out); else if (/\.(ts|tsx)$/.test(f)) out.push(p); } return out; }
test("every environment variable used in src/ is documented in .env.example", () => {
  const doc = readFileSync(".env.example", "utf8"); const documented = new Set([...doc.matchAll(/^#?\s*([A-Z][A-Z0-9_]{3,})=/gm)].map((m) => m[1]!));
  const used = new Set<string>();
  for (const f of walk("src")) { const t = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, ""); for (const m of t.matchAll(/process\.env\.([A-Z][A-Z0-9_]+)/g)) used.add(m[1]!); for (const m of t.matchAll(/\benv\.([A-Z][A-Z0-9_]{3,})\b/g)) used.add(m[1]!); for (const m of t.matchAll(/\benv\[\s*"([A-Z][A-Z0-9_]+)"\s*\]/g)) used.add(m[1]!); }
  const missing = [...used].filter((v) => !documented.has(v) && !AUTOMATIC.has(v)).sort();
  assert.deepEqual(missing, [], `undocumented variables: ${missing.join(", ")}`);
});
test(".env.example holds no real-looking secret values", () => {
  const doc = readFileSync(".env.example", "utf8");
  for (const line of doc.split("\n")) { const m = /^([A-Z0-9_]*(SECRET|PASS|KEY|TOKEN)[A-Z0-9_]*)=(.+)$/.exec(line); if (m && !/^(your|xxx|<|changeme|\s*$)/i.test(m[3]!) && !["false", "true"].includes(m[3]!)) assert.fail(`${m[1]} has a value`); }
});
