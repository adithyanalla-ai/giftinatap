import { paymentConfig } from "@/lib/server/razorpay";
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { publicCapabilities } from "@/lib/config";
import { adminSupabase } from "@/lib/supabase/admin";
import { mailerMode } from "@/lib/email/mailer";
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
  {
    const cfg = paymentConfig();
    const tbl = pc.database ? await cnt(db, "payments") : null;
    const ev = pc.database ? await db.from("payment_events").select("received_at, status").order("received_at", { ascending: false }).limit(1) : null;
    const lastEv = (ev?.data as { received_at: string; status: string }[] | null)?.[0];
    const keysOk = paymentConfig(process.env, false);
    if (!(pc.payments || sc.payments)) push("payments", "Payments", "disabled", "Switched off. No payment can be taken.");
    else if (!cfg.ok) push("payments", "Payments", "degraded", `Switched on but not usable: ${cfg.reason.replace(/_/g, " ")}. Nothing can be charged until this is fixed.`);
    else if (tbl === null) push("payments", "Payments", "degraded", "Payment settings are valid, but the payment tables could not be read. Migration 0012 may not be applied.");
    else push("payments", "Payments", "configured", `Valid ${cfg.mode.toUpperCase()}-mode settings (public and server key match, webhook secret present, tables present). ${lastEv ? `Last webhook ${lastEv.status} at ${lastEv.received_at}.` : "No webhook received yet."} No live payment has been verified by this page.`);
    void keysOk;
  }

  const env = serverEnv();
  const wait = pc.database ? await cnt(db, "notification_outbox", (q) => (q as unknown as { in: (a: string, b: string[]) => unknown }).in("status", ["pending", "failed"])) : null;
  const dead = pc.database ? await cnt(db, "notification_outbox", (q) => (q as unknown as { eq: (a: string, b: string) => unknown }).eq("status", "abandoned")) : null;
  const last = pc.database ? await db.from("notification_outbox").select("delivered_at").not("delivered_at", "is", null).order("delivered_at", { ascending: false }).limit(1) : null;
  const lastAt = (last?.data as { delivered_at: string }[] | null)?.[0]?.delivered_at;
  push("worker", "Notification worker", !pc.database ? "disabled" : wait === null ? "degraded" : dead ? "degraded" : "reachable",
    !pc.database ? "Database is off." : wait === null ? "The outbox could not be read." : `${wait} waiting, ${dead ?? 0} abandoned. Last accepted by the provider: ${lastAt ? fmtIST(lastAt) : "never"}. “Accepted” is not proof of inbox delivery.`);
  // ---- Email and scheduled jobs: OBSERVED execution (heartbeats written by the jobs themselves), never inferred from settings ----
  const mode = mailerMode();
  push("email-config", "Email configuration", mode.mode === "off" ? "disabled" : "configured", mode.mode === "off" ? `Off: ${mode.reason ?? "not enabled"}.` : mode.mode === "dry-run" ? "Enabled in dry-run: messages are rendered and counted but NOTHING is sent." : "Enabled with real SMTP delivery. Settings are present; no message has been exercised by this page.");
  push("email-dryrun", "Email dry-run", mode.mode === "dry-run" ? "configured" : mode.mode === "smtp" ? "degraded" : "disabled", mode.mode === "dry-run" ? "Dry-run is ON, so real delivery is safely held back." : mode.mode === "smtp" ? "Dry-run is OFF: the scheduled worker is sending real emails." : "Not applicable while email is off.");
  const hb = pc.database ? await db.from("ops_heartbeats").select("job, ok, mode, at").order("at", { ascending: false }).limit(200) : null;
  const hbRows = (hb && !hb.error ? hb.data : null) as { job: string; ok: boolean; mode: string | null; at: string }[] | null;
  const ago = (iso: string) => { const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000); return m < 90 ? `${m} min ago` : `${Math.round(m / 60)} h ago`; };
  const job = (id: string, label: string, key: string, staleMin: number, what: string) => {
    if (!pc.database) return push(id, label, "disabled", "Database is off.");
    if (!hbRows) return push(id, label, "degraded", "Execution records are not available yet (migration 0010 not applied or not readable). Configuration is NOT evidence that the job runs.");
    const ok = hbRows.find((h) => h.job === key && h.ok); const any = hbRows.find((h) => h.job === key); const lastBad = hbRows.find((h) => h.job === key && !h.ok);
    if (!any) return push(id, label, "configured", `${what}: no execution has been recorded. Either the schedule has not run since migration 0010 was applied, or it is not configured.`);
    if (!ok) return push(id, label, "degraded", `${what}: the latest run (${fmtIST(any.at)}) reported a problem and none has succeeded since.`);
    const stale = Date.now() - new Date(ok.at).getTime() > staleMin * 60000;
    push(id, label, stale ? "degraded" : "verified", `${what}: last successful run ${fmtIST(ok.at)} (${ago(ok.at)})${ok.mode ? `, mode ${ok.mode}` : ""}.${lastBad ? ` Last failed run: ${fmtIST(lastBad.at)}${new Date(lastBad.at) > new Date(ok.at) ? " (more recent than the last success: investigate)" : ""}.` : ""}${stale ? ` That is older than expected (${staleMin} min); check the scheduler.` : ""}`);
  };
  job("email-worker", "Email worker (last successful execution)", "email", 20, "Runs every 5 minutes");
  job("enquiry-worker", "Enquiry worker (last successful execution)", "outbox", 20, "Runs every 5 minutes");
  job("media-report", "Media report (last execution)", "media_report", 36 * 60, "Runs daily, report-only unless cleanup is switched on");
  const eq = pc.database ? await db.from("email_outbox").select("status, delivery_state, attempts") : null;
  if (eq && !eq.error) {
    const rows = (eq.data ?? []) as { status: string; delivery_state: string; attempts: number }[]; const n = (f: (r: { status: string; delivery_state: string; attempts: number }) => boolean) => rows.filter(f).length;
    const waiting = n((r) => r.status === "pending" || r.status === "failed"), retryable = n((r) => r.status === "failed" && r.attempts < 6), uncertain = n((r) => r.delivery_state === "uncertain"), bad = n((r) => r.delivery_state === "smtp_rejected" || r.delivery_state === "uncertain" || r.status === "abandoned");
    push("email-queue", "Email queue and failed deliveries", bad || uncertain ? "degraded" : "reachable", `${waiting} waiting, ${n((r) => r.delivery_state === "smtp_accepted" || r.delivery_state === "mailbox_confirmed")} accepted by the mail server, ${n((r) => r.delivery_state === "mailbox_confirmed")} confirmed in a mailbox, ${bad} failed, rejected or uncertain (never retried automatically): ${uncertain} uncertain (needs administrator review), ${retryable} failed and still retrying with backoff.${uncertain ? " ACTION: review them under Admin, Email delivery." : ""}${rows.length >= 1000 ? " Counts cover the first 1,000 rows." : ""}`);
  } else if (pc.database) push("email-queue", "Email queue and failed deliveries", "degraded", "The email queue could not be read (migration 0009 or 0010 may be missing).");
  const cron = !!(process.env.CRON_SECRET ?? "").trim();
  push("cron", "Scheduled jobs", cron ? "configured" : "disabled", cron ? "The shared secret for the job endpoints is set. Whether the scheduler actually calls them is visible in the Vercel dashboard, not from here." : "No job secret is set; the job endpoints refuse every call.");
  void env;
  return out;
}
