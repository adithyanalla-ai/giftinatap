/**
 * Test support: a minimal stand-in for the Supabase client that runs the REAL migrations in an in-process Postgres (PGlite).
 * `rpc()` calls the actual SQL functions as service_role; `from().select()` reads as service_role or, for `userClient`, as a signed-in customer (RLS applies).
 * This is a LOCAL DATABASE + MOCK PROVIDER integration harness: no Supabase project, no Razorpay.
 */
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

type Res = { data: unknown; error: { message: string; code: string } | null };
export async function makeDb() {
  const db = new PGlite({ extensions: { pgcrypto } });
  const setup = readFileSync(join(process.cwd(), "tests/db/rls.test.mjs"), "utf8").match(/await db\.exec\(`([\s\S]*?)`\);/)![1]!;
  await db.exec(setup);
  const dir = join(process.cwd(), "supabase/migrations");
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) await db.exec(readFileSync(join(dir, f), "utf8"));
  const setRole = (uid: string | null, role: string) => db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false);`);
  const reset = () => db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);");
  const retset = new Map<string, boolean>();
  for (const r of (await db.query("select proname, proretset from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'")).rows as { proname: string; proretset: boolean }[]) retset.set(r.proname, r.proretset);
  const err = (e: unknown): Res => ({ data: null, error: { message: (e as Error).message, code: (e as { code?: string }).code ?? "XX000" } });

  function client(uid: string | null, role: "service_role" | "authenticated") {
    const sub = uid ?? "00000000-0000-0000-0000-000000000000";
    const runAs = async <T>(fn: () => Promise<T>) => { await setRole(sub, role); try { return await fn(); } finally { await reset(); } };
    return {
      async rpc(name: string, args: Record<string, unknown> = {}): Promise<Res> {
        const keys = Object.keys(args);
        const sql = `select * from public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")})`;
        try {
          const rows = (await runAs(() => db.query(sql, keys.map((k) => { const v = args[k]; return v !== null && typeof v === "object" ? JSON.stringify(v) : v; })))).rows as Record<string, unknown>[];
          return { data: retset.get(name) ? rows : (rows[0] ? Object.values(rows[0])[0] : null), error: null };
        } catch (e) { return err(e); }
      },
      from(table: string) {
        const st = { cols: "*", where: [] as string[], params: [] as unknown[], limit: 0 };
        const b: Record<string, unknown> = {};
        const add = (sql: string, v?: unknown) => { if (v !== undefined) { st.params.push(v); st.where.push(sql.replace("?", `$${st.params.length}`)); } else st.where.push(sql); return b; };
        b.select = (cols: string) => { st.cols = cols.replace(/payments\(razorpay_payment_id\)/, "(select to_jsonb(p) from (select razorpay_payment_id from public.payments where id = refunds.payment_id) p) as payments"); return b; };
        b.eq = (c: string, v: unknown) => add(`${c} = ?`, v);
        b.in = (c: string, v: unknown[]) => add(`${c} = any(?)`, v);
        b.is = (c: string, v: unknown) => add(`${c} is ${v === null ? "null" : String(v)}`);
        b.lt = (c: string, v: unknown) => add(`${c} < ?`, v);
        b.limit = (n: number) => { st.limit = n; return b; };
        const run = async (): Promise<Res> => {
          try {
            const sql = `select ${st.cols} from public.${table}${st.where.length ? " where " + st.where.join(" and ") : ""}${st.limit ? " limit " + st.limit : ""}`;
            return { data: (await runAs(() => db.query(sql, st.params))).rows, error: null };
          } catch (e) { return err(e); }
        };
        b.maybeSingle = async () => { const r = await run(); return r.error ? r : { data: (r.data as unknown[])[0] ?? null, error: null }; };
        b.then = (res: (v: Res) => unknown, rej: (e: unknown) => unknown) => run().then(res, rej);
        return b;
      },
    };
  }
  return { db, q: async (sql: string, p?: unknown[]) => (await db.query(sql, p)).rows as Record<string, unknown>[], admin: client(null, "service_role"), userClient: (uid: string) => client(uid, "authenticated") };
}
