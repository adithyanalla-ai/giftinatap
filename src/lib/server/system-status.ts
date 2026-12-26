import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { publicCapabilities } from "@/lib/config";
import { adminSupabase } from "@/lib/supabase/admin";
import { serverCapabilities, serverEnv } from "./env";
import { fmtIST } from "./admin-query";

/**
 * Administrator-only capability report. A state is only "verified" when something was actually exercised in this request; an environment
 * variable existing is at most "configured". No value, key, secret, URL or hostname is ever included in the output.
 *   disabled   – switched off (or not set up)
 *   configured – settings present, nothing exercised
 *   reachable  – a live probe answered
 *   degraded   – a probe ran and something is wrong
 *   verified   – a functional check passed in this request
 */
export type CapState = "disabled" | "configured" | "reachable" | "degraded" | "verified";
export interface Capability { id: string; label: string; state: CapState; detail: string }

const timeout = (ms: number) => AbortSignal.timeout(ms);
async function probeAuth(): Promise<boolean> {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, ""); const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  if (!url || !key) return false;
  try { const r = await fetch(`${url}/auth/v1/health`, { headers: { apikey: key }, signal: timeout(4000), cache: "no-store" }); return r.ok; } catch { return false; }
}
const cnt = async (db: SupabaseClient, t: string, f?: (q: ReturnType<SupabaseClient["from"]>) => unknown) => {
  const base = db.from(t).select("id", { count: "exact", head: true });
  const r = (await (f ? (f(base as never) as typeof base) : base)) as { error: unknown; count: number | null };
  return r.error ? null : (r.count ?? 0);
};

export async function systemStatus(db: SupabaseClient): Promise<Capability[]> {
  const pc = publicCapabilities(); const sc = serverCapabilities(); const out: Capability[] = [];
  const push = (id: string, label: string, state: CapState, detail: string) => out.push({ id, label, state, detail });

  // Authentication: this page rendering means the Auth server validated the caller's session and the database confirmed their role.
  if (!pc.auth) push("auth", "Authentication", "disabled", "Accounts are switched off.");
  else { const up = await probeAuth(); push("auth", "Authentication", up ? "verified" : "degraded", up ? "The Auth service answered and validated your administrator session for this request." : "The Auth service did not answer a health probe, although your session was accepted."); }

  const templates = pc.database ? await cnt(db, "templates") : null;
  const packs = pc.database ? await cnt(db, "products", (q) => (q as unknown as { eq: (a: string, b: string) => unknown }).eq("kind", "pack")) : null;
  if (!pc.database) push("db", "Database", "disabled", "Account data is switched off.");
  else if (templates === null) push("db", "Database", "degraded", "A catalogue query failed under your session. Check the database grants.");
  else push("db", "Database", templates === 12 && packs === 6 ? "verified" : "degraded", `Catalogue read OK: ${templates} templates and ${packs ?? "?"} packs (expected 12 and 6).`);

  const mig = pc.database ? await db.rpc("admin_overview_counts") : null;
  push("mig8", "Migration 0008 (V5.8 admin reads, profile name, pack import key)", !pc.database ? "disabled" : mig && !mig.error ? "verified" : "degraded", !pc.database ? "Database is off." : mig && !mig.error ? "The paged customer and overview functions answered." : "Not applied to this project yet. Admin pages use their simpler fallback until it is.");

  const gifts = pc.database ? await cnt(db, "gifts") : null;
  push("drafts", "Cloud drafts", !pc.auth || !pc.database ? "disabled" : gifts === null ? "degraded" : "reachable", !pc.auth || !pc.database ? "Needs accounts and database switched on." : gifts === null ? "The gifts table could not be read." : `The gifts table answered (${gifts} rows). Saving a draft itself is exercised by the test suites, not by this page.`);
  const ws = pc.database ? await cnt(db, "pack_workspaces") : null;
  push("packs", "Gift pack workspaces", !pc.database ? "disabled" : ws === null ? "degraded" : "reachable", !pc.database ? "Database is off." : ws === null ? "The pack workspaces table could not be read." : `The pack workspaces table answered (${ws} rows).`);

  // Private storage: list buckets with the server key and check the privacy flag. Names of buckets are fixed by the app; nothing else is reported.
  if (!pc.storage) push("storage", "Private storage", "disabled", "Cloud photo storage is switched off.");
  else {
    const svc = adminSupabase();
    if (!svc) push("storage", "Private storage", "configured", "Switched on, but the server key is not set, so bucket privacy cannot be checked here.");
    else {
      const { data, error } = await svc.storage.listBuckets();
      const want = ["gift-media", "media-library"]; const found = (data ?? []).filter((b) => want.includes(b.name));
      if (error) push("storage", "Private storage", "degraded", "The storage service did not answer.");
      else if (found.length !== want.length) push("storage", "Private storage", "degraded", `Missing bucket(s): ${want.filter((w) => !found.some((b) => b.name === w)).join(", ")}.`);
      else if (found.some((b) => b.public)) push("storage", "Private storage", "degraded", `A bucket is PUBLIC: ${found.filter((b) => b.public).map((b) => b.name).join(", ")}. Make it private.`);
      else push("storage", "Private storage", "verified", "Both buckets exist and both are private.");
    }
  }
  const ms = pc.mediaLibrary ? await cnt(db, "media_settings") : null;
  push("media", "Media library", !pc.mediaLibrary ? "disabled" : ms === null ? "degraded" : "reachable", !pc.mediaLibrary ? "My Media is switched off." : ms === null ? "Settings could not be read. Migration 0007 may be missing." : "Library settings answered.");

  push("publishing", "Publishing", pc.publishing ? "configured" : "disabled", pc.publishing ? "Switched on. The paid-entitlement rule is enforced in the database." : "Switched off. Public share links are not being created.");
  push("payments", "Payments", pc.payments || sc.payments ? "configured" : "disabled", pc.payments || sc.payments ? `Settings present (${sc.mode} mode). No payment has been exercised by this page.` : "Switched off. No payment can be taken.");

  const env = serverEnv();
  const wait = pc.database ? await cnt(db, "notification_outbox", (q) => (q as unknown as { in: (a: string, b: string[]) => unknown }).in("status", ["pending", "failed"])) : null;
  const dead = pc.database ? await cnt(db, "notification_outbox", (q) => (q as unknown as { eq: (a: string, b: string) => unknown }).eq("status", "abandoned")) : null;
  const last = pc.database ? await db.from("notification_outbox").select("delivered_at").not("delivered_at", "is", null).order("delivered_at", { ascending: false }).limit(1) : null;
  const lastAt = (last?.data as { delivered_at: string }[] | null)?.[0]?.delivered_at;
  push("worker", "Notification worker", !pc.database ? "disabled" : wait === null ? "degraded" : dead ? "degraded" : "reachable",
    !pc.database ? "Database is off." : wait === null ? "The outbox could not be read." : `${wait} waiting, ${dead ?? 0} abandoned. Last accepted by the provider: ${lastAt ? fmtIST(lastAt) : "never"}. “Accepted” is not proof of inbox delivery.`);
  const cron = !!(process.env.CRON_SECRET ?? "").trim();
  push("cron", "Scheduled jobs", cron ? "configured" : "disabled", cron ? "The shared secret for the job endpoints is set. Whether the scheduler actually calls them is visible in the Vercel dashboard, not from here." : "No job secret is set; the job endpoints refuse every call.");
  void env;
  return out;
}
