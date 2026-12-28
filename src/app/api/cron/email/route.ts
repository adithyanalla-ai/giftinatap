import { randomUUID } from "node:crypto";
import { adminSupabase } from "@/lib/supabase/admin";
import { json } from "@/lib/server/http";
import { cronAuthorised } from "@/lib/submissions/outbox";
import { mailerMode, smtpSender } from "@/lib/email/mailer";
import { heartbeat } from "@/lib/server/heartbeat";
import { processEmails, type EmailStore } from "@/lib/email/worker";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Scheduled email worker. GET with `Authorization: Bearer <CRON_SECRET>`. Sends nothing unless EMAIL_ENABLED=true and SMTP is fully configured. */
export async function GET(req: Request) {
  if (!cronAuthorised(req.headers.get("authorization"), process.env.CRON_SECRET)) return json({ ok: false, code: "unauthorised" }, 401);
  const admin = adminSupabase();
  if (!admin) return json({ ok: false, code: "not_configured", message: "The email worker needs the database integration." }, 503);
  const cfg = mailerMode();
  const store: EmailStore = {
    async claim(limit, worker) { const r = await admin.rpc("claim_due_emails", { p_limit: limit, p_worker: worker }); if (r.error) throw new Error("claim failed"); return (r.data ?? []) as never; },
    async supportsOutcomes() {
      const a = await admin.rpc("email_row_recipient", { p_id: "00000000-0000-0000-0000-000000000000" });
      const b = await admin.rpc("email_begin_attempt", { p_id: "00000000-0000-0000-0000-000000000000", p_worker: "probe" });
      return !a.error && !b.error;
    },
    async begin(id, worker) { const r = await admin.rpc("email_begin_attempt", { p_id: id, p_worker: worker }); if (r.error) throw new Error("begin failed"); return r.data === true; },
    async recover() { const r = await admin.rpc("email_recover_interrupted"); return r.error ? 0 : Number(r.data ?? 0); },
    async record(id, res) {
      const r = await admin.rpc("email_record_outcome", { p_id: id, p_outcome: res.ok ? "accepted" : (res.outcome ?? "failed"), p_provider_id: res.ok ? res.providerId : null, p_accepted: res.ok ? (res.accepted ?? []) : null, p_rejected: res.rejected ?? null, p_response: res.response ?? null, p_error: res.ok ? null : res.error, p_via: "worker" });
      if (r.error) throw new Error("record failed");
    },
    async finish(id, ok, providerId, error) { const r = await admin.rpc("finish_email", { p_id: id, p_ok: ok, p_provider_id: providerId, p_error: error }); if (r.error) throw new Error("finish failed"); },
    async pendingCount() { const r = await admin.from("email_outbox").select("id", { count: "exact", head: true }).in("status", ["pending", "failed"]); return r.count ?? 0; },
  };
  try {
    const summary = await processEmails(store, cfg.mode === "smtp" ? smtpSender() : null, cfg.mode, `mail-${randomUUID().slice(0, 8)}`);
    await heartbeat(admin, "email", !summary.blocked, cfg.mode, { claimed: summary.claimed, sent: summary.sent, failed: summary.failed, pending: summary.pending ?? null, uncertain: summary.uncertain ?? 0, recovered: summary.recovered ?? 0, unrecorded: summary.unrecorded ?? 0 });
    return json({ ok: true, ...summary, ...(cfg.reason ? { reason: cfg.reason } : {}) });
  } catch { await heartbeat(admin, "email", false, cfg.mode, {});
    return json({ ok: false, code: "worker_error", message: "The email worker hit an error. Unsent rows stay queued." }, 500); }
}
