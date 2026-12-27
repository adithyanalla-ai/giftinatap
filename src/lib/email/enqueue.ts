import { adminSupabase } from "@/lib/supabase/admin";
import type { EmailTemplate } from "./templates";

/**
 * Queue an email for an event. Best effort and idempotent: the same `dedupeKey` is accepted once. A failure here never breaks the action
 * that caused it (publishing still succeeds); the missing email is reported to the server log without personal data.
 */
export async function enqueueEmail(opts: { template: EmailTemplate; userId?: string; enquiryId?: string; dedupeKey: string; payload?: Record<string, unknown> }): Promise<boolean> {
  const admin = adminSupabase();
  if (!admin) return false;
  try {
    const r = await admin.rpc("enqueue_email", { p_template: opts.template, p_user: opts.userId ?? null, p_enquiry: opts.enquiryId ?? null, p_dedupe: opts.dedupeKey, p_payload: opts.payload ?? {} });
    if (r.error) { console.warn("email enqueue failed", opts.template, r.error.code); return false; }
    return true;
  } catch { console.warn("email enqueue threw", opts.template); return false; }
}
