import "server-only";
import { enqueueEmail } from "@/lib/email/enqueue";
import { adminSupabase } from "@/lib/supabase/admin";
import { SUBMISSION_LABELS, type SubmissionType } from "./model";
import type { OutboxRow, OutboxStore } from "./outbox";
import type { SubmissionRepository, StoredSubmission } from "./repository";
import { brand } from "@/lib/brand";
import { ackKey } from "@/lib/email/ack";
import { currentUser } from "@/lib/supabase/server";

/**
 * Abuse protection for the acknowledgement email. The enquiry form is anonymous, so an attacker could type SOMEONE ELSE'S address and make
 * us email them (third-party email bombing). The rule: an automatic email is queued ONLY when the visitor is signed in with a VERIFIED
 * account whose own address is the one on the enquiry. Everyone else still gets the on-screen confirmation and their enquiry still reaches
 * the team; no email goes to an address that has not proved it belongs to the sender. Even then there is at most one acknowledgement per
 * address per day, however many enquiries are sent.
 */
async function ackAllowed(email: string): Promise<boolean> {
  try {
    const who = await currentUser();
    return !!who && !!who.user.email_confirmed_at && (who.user.email ?? "").trim().toLowerCase() === email.trim().toLowerCase();
  } catch { return false; }
}

/**
 * Durable enquiry storage and notification outbox on Supabase (server credential, tables that no browser role can write).
 * The enquiry row is the authoritative record (unique `request_key`, so a double click or retry returns the original id);
 * the outbox row is the work item for the Formspree notification and is retried by the worker. No private gift content is ever stored here.
 */
export const supabaseSubmissionRepository: SubmissionRepository = {
  mode: "supabase+formspree",
  async create(s: StoredSubmission) {
    const db = adminSupabase();
    if (!db) throw new Error("database unavailable");
    const row = {
      request_key: s.input.requestKey, type: s.input.type, name: s.input.name, email: s.input.email, phone: s.input.phone ?? null,
      product_kind: s.product.productType === "none" ? null : s.product.productType, product_id: s.product.productType === "none" ? null : s.product.productId,
      product_name: s.product.productName || null, configured_price_paise: s.product.pricePaise, message: s.input.message ?? null,
      source_page: s.input.sourcePage, privacy_acknowledged: true,
    };
    let ins = await db.from("enquiries").insert(row).select("id").single();
    if (ins.error?.code === "23503") ins = await db.from("enquiries").insert({ ...row, product_id: null }).select("id").single(); // catalogue row not seeded for this gift yet
    let id = (ins.data as { id: string } | null)?.id;
    let duplicate = false;
    if (ins.error) {
      if (ins.error.code !== "23505") throw new Error("enquiry insert failed");
      const ex = await db.from("enquiries").select("id").eq("request_key", s.input.requestKey).single();
      if (ex.error || !ex.data) throw new Error("enquiry lookup failed");
      id = (ex.data as { id: string }).id; duplicate = true;
    }
    const ob = await db.from("notification_outbox").insert({ enquiry_id: id, provider: "formspree" });
    if (ob.error && ob.error.code !== "23505") throw new Error("outbox insert failed"); // 23505: already queued by the first request
    if (!duplicate && s.input.type !== "content-report" && (await ackAllowed(s.input.email))) await enqueueEmail({ template: "support_ack", enquiryId: id!, dedupeKey: ackKey(s.input.email) }); // idempotent; never blocks the enquiry
    return { id: id!, duplicate };
  },
  async recordDelivery() { /* delivery state is recorded by the worker through finish_notification */ },
};

type Enq = { id: string; type: SubmissionType; name: string; email: string; phone: string | null; product_kind: string | null; product_id: string | null; product_name: string | null; configured_price_paise: number | null; message: string | null; source_page: string; created_at: string };
/** Same flat, minimal payload as the inline path: contact details and the product name only. */
export function payloadFromEnquiry(e: Enq): Record<string, string> {
  const label = SUBMISSION_LABELS[e.type] ?? e.type;
  const out: Record<string, string> = { _subject: `${brand.brandName} · ${label}${e.product_name ? ` · ${e.product_name}` : ""}`, submissionId: e.id, type: e.type, typeLabel: label, name: e.name, email: e.email, receivedAt: e.created_at, sourcePage: e.source_page, privacyAcknowledged: "yes" };
  if (e.phone) out.phone = e.phone;
  if (e.message) out.message = e.message;
  if (e.product_name) { out.productType = e.product_kind ?? "gift"; if (e.product_id) out.productId = e.product_id; out.productName = e.product_name; if (e.configured_price_paise) out.configuredPrice = `₹${(e.configured_price_paise / 100).toLocaleString("en-IN")}`; }
  return out;
}

export function supabaseOutboxStore(): OutboxStore | null {
  const db = adminSupabase();
  if (!db) return null;
  return {
    async claim(limit, worker) {
      const c = await db.rpc("claim_due_notifications", { p_limit: limit, p_worker: worker });
      if (c.error) throw new Error("claim failed");
      const rows = (c.data ?? []) as { id: string; attempts: number; enquiry_id: string }[];
      if (!rows.length) return [];
      const e = await db.from("enquiries").select("id, type, name, email, phone, product_kind, product_id, product_name, configured_price_paise, message, source_page, created_at").in("id", rows.map((r) => r.enquiry_id));
      if (e.error) throw new Error("enquiry lookup failed");
      const by = new Map(((e.data ?? []) as Enq[]).map((x) => [x.id, x]));
      const out: OutboxRow[] = [];
      for (const r of rows) {
        const enq = by.get(r.enquiry_id);
        if (enq) out.push({ id: r.id, attempts: r.attempts, payload: payloadFromEnquiry(enq) });
        else await db.rpc("finish_notification", { p_id: r.id, p_http: null, p_error: "enquiry missing" });
      }
      return out;
    },
    async finish(id, httpStatus, error) {
      const f = await db.rpc("finish_notification", { p_id: id, p_http: httpStatus, p_error: error });
      if (f.error) throw new Error("finish failed");
    },
  };
}
