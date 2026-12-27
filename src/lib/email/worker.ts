import { renderEmail, EMAIL_TEMPLATES, type EmailTemplate } from "./templates";
import type { Sender } from "./mailer";

export interface EmailRow { id: string; template: string; to_email: string | null; payload: Record<string, unknown>; attempts: number }
export interface EmailStore {
  claim(limit: number, worker: string): Promise<EmailRow[]>;
  finish(id: string, ok: boolean, providerId: string | null, error: string | null): Promise<void>;
  /** Records the precise outcome (migration 0010). When provided, ambiguous outcomes are parked instead of retried. */
  record?(id: string, r: import("./mailer").SendResult): Promise<void>;
  /** Whether the database can record precise outcomes. Real sending is refused without it, so an ambiguous result can never trigger a duplicate. */
  supportsOutcomes?(): Promise<boolean>;
  pendingCount(): Promise<number>;
}
export interface EmailSummary { mode: "off" | "dry-run" | "smtp"; claimed: number; sent: number; failed: number; skipped: number; uncertain?: number; pending?: number; blocked?: string }

/**
 * One worker pass. "off": nothing is claimed (rows stay queued) and the pending count is reported. "dry-run": templates are rendered and
 * checked but NOTHING is claimed, sent or marked. "smtp": rows are claimed, sent, and marked sent ONLY with the provider's message id.
 */
export async function processEmails(store: EmailStore, send: Sender | null, mode: "off" | "dry-run" | "smtp", worker: string, limit = 10): Promise<EmailSummary> {
  const s: EmailSummary = { mode, claimed: 0, sent: 0, failed: 0, skipped: 0 };
  if (mode !== "smtp" || !send) { s.pending = await store.pendingCount(); return s; }
  if (store.supportsOutcomes && !(await store.supportsOutcomes())) { s.pending = await store.pendingCount(); s.blocked = "migration 0010 is required before real delivery"; return s; }
  const rows = await store.claim(limit, worker);
  s.claimed = rows.length;
  for (const r of rows) {
    if (!r.to_email || !EMAIL_TEMPLATES.includes(r.template as EmailTemplate)) { await store.finish(r.id, false, null, r.to_email ? "unknown template" : "no recipient address"); s.skipped++; continue; }
    let msg;
    try { msg = renderEmail(r.template as EmailTemplate, r.payload ?? {}); } catch { await store.finish(r.id, false, null, "render failed"); s.failed++; continue; }
    const res = await send({ to: r.to_email, ...msg });
    if (store.record) await store.record(r.id, res);
    else if (res.ok) await store.finish(r.id, true, res.providerId, null);
    else await store.finish(r.id, false, null, res.error);
    if (res.ok) s.sent++; else if (res.outcome === "uncertain") { s.uncertain = (s.uncertain ?? 0) + 1; s.failed++; } else s.failed++;
  }
  return s;
}
