import "server-only";
import type { ResolvedProduct, SubmissionInput } from "./model";
import type { DeliveryResult } from "./formspree";

/**
 * Submission persistence contract for the FUTURE Supabase dual-delivery mode.
 *
 *   formspree-only (today):  validate → deliver to Formspree → respond.        Nothing is stored by Tap For Surprise.
 *   supabase+formspree (later): validate → insert authoritative row (unique request_key) → enqueue outbox →
 *                               deliver notification → record result → retry from the outbox with backoff.
 *
 * Tables are drafted in supabase/migrations (enquiries, notification_outbox). No migration has been run.
 */
export interface StoredSubmission { id: string; input: SubmissionInput; product: ResolvedProduct; receivedAt: string }
export interface SubmissionRepository {
  readonly mode: "formspree-only" | "supabase+formspree";
  /** Idempotent on requestKey: a repeat returns the original id rather than a new record. */
  create(s: StoredSubmission): Promise<{ id: string; duplicate: boolean }>;
  recordDelivery(id: string, r: DeliveryResult): Promise<void>;
}

/** Current mode: honest no-op. Submissions are NOT stored in a database. */
export const formspreeOnlyRepository: SubmissionRepository = {
  mode: "formspree-only",
  async create(s) { return { id: s.id, duplicate: false }; },
  async recordDelivery() { /* nothing is persisted in this mode */ },
};

/** Durable mode only when the owner switched the database on AND the server holds the credential; otherwise the honest formspree-only path. */
export function databaseSubmissionsEnabled(): boolean {
  return process.env.NEXT_PUBLIC_DATABASE_ENABLED === "true" && !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.SUPABASE_SERVICE_ROLE_KEY;
}
export function getSubmissionRepository(): SubmissionRepository {
  if (databaseSubmissionsEnabled()) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require("./supabase-store") as typeof import("./supabase-store")).supabaseSubmissionRepository;
  }
  return formspreeOnlyRepository;
}
