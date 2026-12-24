import "server-only";
import type { DeliveryResult } from "./formspree";

/**
 * Notification outbox worker logic. The store is the database contract from supabase/migrations/0003
 * (`claim_due_notifications` / `finish_notification`); the delivery function is the Formspree adapter.
 * Keeping them separate means retry, back-off and duplicate-protection behaviour is testable without a database.
 *
 * Guarantees (mirrored by the SQL and verified by tests/db/rls.test.mjs):
 *  - a row is claimed by one worker at a time (SKIP LOCKED); a crashed worker's lock expires after five minutes;
 *  - only a 2xx marks a row sent, and a sent row never reverts;
 *  - failures retry with exponential back-off (2, 4, 8, 16, 32 minutes) and are abandoned after six attempts.
 */
export const MAX_ATTEMPTS = 6;
export interface OutboxRow { id: string; attempts: number; payload: Record<string, string> }
export interface OutboxStore {
  claim(limit: number, worker: string): Promise<OutboxRow[]>;
  finish(id: string, httpStatus: number | null, error: string | null): Promise<void>;
}
export type Deliver = (payload: Record<string, string>) => Promise<DeliveryResult>;
export interface OutboxSummary { claimed: number; sent: number; failed: number }

/** Minutes until the next attempt after `attempts` failed attempts (matches the SQL: 1 minute * 2^attempts). */
export const backoffMinutes = (attempts: number): number => 2 ** attempts;

export async function processOutbox(store: OutboxStore, deliver: Deliver, worker: string, limit = 10): Promise<OutboxSummary> {
  const rows = await store.claim(limit, worker);
  let sent = 0, failed = 0;
  for (const row of rows) {
    try {
      const r = await deliver(row.payload);
      if (r.status === "accepted") { await store.finish(row.id, r.httpStatus ?? 200, null); sent++; }
      else { await store.finish(row.id, r.httpStatus ?? null, r.status); failed++; }
    } catch (e) {
      await store.finish(row.id, null, e instanceof Error ? e.message.slice(0, 200) : "delivery error");
      failed++;
    }
  }
  return { claimed: rows.length, sent, failed };
}

/** Constant-time bearer check for the cron route. An unset secret never authorises anything. */
export function cronAuthorised(header: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < 16 || !header?.startsWith("Bearer ")) return false;
  const given = header.slice(7);
  if (given.length !== secret.length) return false;
  let diff = 0;
  for (let i = 0; i < secret.length; i++) diff |= given.charCodeAt(i) ^ secret.charCodeAt(i);
  return diff === 0;
}

/** Supabase-backed store when the database is on; otherwise there is nothing to process. */
export function getOutboxStore(): OutboxStore | null {
  if (process.env.NEXT_PUBLIC_DATABASE_ENABLED !== "true") return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require("./supabase-store") as typeof import("./supabase-store")).supabaseOutboxStore();
}
