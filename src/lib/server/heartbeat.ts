import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Records that a scheduled job actually ran (and whether it succeeded), so the System Status page can report observed execution instead of
 * guessing from configuration. Best effort: a missing table (migration 0010 not applied yet) or any error is ignored and never affects the job.
 * Nothing personal is ever written: only counts and the job's mode.
 */
export async function heartbeat(db: SupabaseClient, job: "email" | "outbox" | "media_report" | "smtp_verify", ok: boolean, mode: string, summary: Record<string, number | string | boolean | null>): Promise<void> {
  try { await db.rpc("record_heartbeat", { p_job: job, p_ok: ok, p_mode: mode, p_summary: summary }); } catch { /* optional */ }
}
