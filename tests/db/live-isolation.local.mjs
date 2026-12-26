// Runs supabase/manual/tests/live_isolation_test.sql against the local harness (restricted hosted-like default privileges).
// Expected: the script raises "ISOLATION REPORT ... PASSED: 81 FAILED: 0" and rolls everything back.
import { PGlite } from "@electric-sql/pglite"; import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync, readdirSync } from "node:fs";
const setup = readFileSync(new URL("./rls.test.mjs", import.meta.url), "utf8").match(/await db\.exec\(`([\s\S]*?)`\);/)[1];
const db = new PGlite({ extensions: { pgcrypto } });
await db.exec(setup);
const dir = new URL("../../supabase/migrations/", import.meta.url);
for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) await db.exec(readFileSync(new URL(f, dir), "utf8"));
let msg = "";
try { await db.exec(readFileSync(new URL("../../supabase/manual/tests/live_isolation_test.sql", import.meta.url), "utf8")); msg = "NO REPORT RAISED"; } catch (e) { msg = e.message; }
console.log(msg.split("\n").filter((l) => /ISOLATION REPORT|PASSED|FAIL/.test(l)).join("\n") || msg.slice(0, 600));
const left = (await db.query("select (select count(*) from public.gifts)+(select count(*) from auth.users) c")).rows[0].c;
console.log("rows left behind:", left);
const ok = /PASSED: 81\s+FAILED: 0/.test(msg) && Number(left) === 0;
process.exit(ok ? 0 : 1);
