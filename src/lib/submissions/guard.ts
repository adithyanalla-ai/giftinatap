import "server-only";

/**
 * Best-effort, in-memory protections. On serverless hosting each instance has its own memory, so these reduce abuse and
 * accidental double sends but are NOT a global guarantee; the durable version is the future Supabase-backed outbox
 * (unique request key + per-IP counters). See docs/formspree-submissions.md.
 */
const hits = new Map<string, number[]>();
const seen = new Map<string, { at: number; result: unknown }>();

export const RATE = { windowMs: 10 * 60_000, get max() { const n = Number(process.env.SUBMISSION_RATE_MAX); return Number.isInteger(n) && n > 0 ? n : 5; } };
const DEDUPE_MS = 15 * 60_000;

export function rateLimited(ip: string, now = Date.now()): boolean {
  const arr = (hits.get(ip) ?? []).filter((t) => now - t < RATE.windowMs);
  if (arr.length >= RATE.max) { hits.set(ip, arr); return true; }
  arr.push(now); hits.set(ip, arr);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < RATE.windowMs)) hits.delete(k);
  return false;
}
/** Same sliding window with a caller-chosen ceiling and key namespace (RSVPs allow more than enquiries: guests on one network are normal). */
export function rateLimitedAt(key: string, max: number, now = Date.now()): boolean {
  const arr = (hits.get(key) ?? []).filter((t) => now - t < RATE.windowMs);
  if (arr.length >= max) { hits.set(key, arr); return true; }
  arr.push(now); hits.set(key, arr);
  return false;
}
export function previousResult(key: string, now = Date.now()): unknown | undefined {
  const s = seen.get(key); if (!s) return undefined;
  if (now - s.at > DEDUPE_MS) { seen.delete(key); return undefined; }
  return s.result;
}
export function remember(key: string, result: unknown, now = Date.now()) {
  seen.set(key, { at: now, result });
  if (seen.size > 5000) for (const [k, v] of seen) if (now - v.at > DEDUPE_MS) seen.delete(k);
}
export function resetGuards() { hits.clear(); seen.clear(); }
