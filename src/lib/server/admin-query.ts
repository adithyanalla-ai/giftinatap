/**
 * Pure helpers for administrator list pages: server-side paging, bounded filters and Asia/Kolkata day boundaries.
 * Database timestamps stay timestamptz (UTC instants); only the human-facing day boundaries and display use India Standard Time.
 */
export const PAGE_SIZE = 25;
export const ADMIN_TZ = "Asia/Kolkata";
export type SP = Record<string, string | string[] | undefined>;
export const one = (sp: SP, k: string): string => { const v = sp[k]; return (Array.isArray(v) ? v[0] : v) ?? ""; };

/** 1-based page from the query string, clamped to a sane range so a forged value can never request an unbounded window. */
export function parsePage(sp: SP): number { const n = Number.parseInt(one(sp, "page"), 10); return Number.isFinite(n) ? Math.min(Math.max(n, 1), 10_000) : 1; }
export const rangeFor = (page: number): [number, number] => [(page - 1) * PAGE_SIZE, (page - 1) * PAGE_SIZE + PAGE_SIZE - 1];

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
/** Start of an India calendar day as a UTC ISO instant ("2026-12-01" -> 2026-11-30T18:30:00.000Z), or null when the text is not a real date. */
export function istDayStart(day: string): string | null {
  const m = DAY.exec(day); if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = Date.UTC(y, mo - 1, d);
  const chk = new Date(t);
  if (chk.getUTCFullYear() !== y || chk.getUTCMonth() !== mo - 1 || chk.getUTCDate() !== d) return null;
  return new Date(t - 5.5 * 3600_000).toISOString();
}
/** Inclusive date range in IST: `to` includes the whole of that day (the filter is "created before the start of the next day"). */
export function istRange(from: string, to: string): { gte: string | null; lt: string | null } {
  const gte = istDayStart(from);
  const next = istDayStart(to);
  return { gte, lt: next ? new Date(Date.parse(next) + 86_400_000).toISOString() : null };
}
/** Restricts a free value to a known list (filters are never pasted into a query unchecked). */
export const oneOf = <T extends string>(v: string, allowed: readonly T[]): T | "" => ((allowed as readonly string[]).includes(v) ? (v as T) : "");
/** Search text safe to place inside an ilike pattern. */
export const likeEscape = (s: string) => s.trim().slice(0, 80).replace(/[\\%_]/g, (c) => `\\${c}`);
/** IST display: "27 Dec 2026, 9:05 pm IST". */
export function fmtIST(v: unknown): string {
  if (!v) return "—"; const t = new Date(String(v)); if (Number.isNaN(t.getTime())) return "—";
  return `${t.toLocaleString("en-IN", { timeZone: ADMIN_TZ, day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true })} IST`;
}
