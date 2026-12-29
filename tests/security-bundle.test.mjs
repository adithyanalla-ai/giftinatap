/* V6.0: server secrets must never reach the browser bundle, and no secret-shaped Razorpay value may be committed.
 * Usage: node tests/security-bundle.test.mjs [dir-with-.next]  (default: the payments-enabled test build) */
import fs from "node:fs"; import path from "node:path"; import { execSync } from "node:child_process";
const dir = process.argv[2] || "/tmp/giat-pay";
let pass = 0, fail = 0; const ok = (n, c, x = "") => { console.log(`${c ? "PASS" : "FAIL"}  ${n} ${c ? "" : x}`); c ? pass++ : fail++; };
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = walk(path.join(dir, ".next/static")).filter((f) => /\.(js|css|html|map)$/.test(f));
const blob = files.map((f) => fs.readFileSync(f, "utf8")).join("\n");
ok("client bundle scanned", files.length > 10, String(files.length));
for (const needle of ["RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET", "mock_key_secret_for_local_tests_only", "mock_webhook_secret_for_local_tests_only", "SUPABASE_SERVICE_ROLE_KEY", "sb_secret_mock", "mock_cron_secret_local_only"]) ok(`client bundle does not contain ${needle}`, !blob.includes(needle));
ok("client bundle does not import the razorpay SDK server module", !/razorpay\/dist|Razorpay\(\{\s*key_id/.test(blob));
const tracked = execSync("git ls-files", { encoding: "utf8" }).split("\n").filter(Boolean).filter((f) => !/^(tests\/|docs\/|package-lock)/.test(f) && !/\.(png|jpg|webp|woff2?|ico|svg|mp3)$/.test(f));
let leaks = [];
for (const f of tracked) { let t; try { t = fs.readFileSync(f, "utf8"); } catch { continue; } if (/rzp_(test|live)_[A-Za-z0-9]{10,}/.test(t) || /whsec_[A-Za-z0-9]{10,}/.test(t)) leaks.push(f); }
ok("no Razorpay key-shaped value in tracked source", leaks.length === 0, leaks.join(","));
const envEx = fs.readFileSync(".env.example", "utf8");
ok(".env.example has no value for any Razorpay variable", !/^(NEXT_PUBLIC_)?RAZORPAY_[A-Z_]*=\S/m.test(envEx.replace(/^#.*$/gm, "")));
console.log(`\nbundle/secret checks: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
