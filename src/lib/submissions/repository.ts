import "server-only";
import type { ResolvedProduct, SubmissionInput } from "./model";
import type { DeliveryResult } from "./formspree";

/**
 * Submission persistence contract for the FUTURE Supabase dual-delivery mode.
 *
 *   formspree-only (today):  validate → deliver to Formspree → respond.        Nothing is stored by GiftInATap.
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

export function getSubmissionRepository(): SubmissionRepository {
  // A Supabase-backed implementation plugs in here once credentials and migrations exist (see docs/supabase-setup.md).
  return formspreeOnlyRepository;
}
