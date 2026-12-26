export type CloudErrorCode = "unauthenticated" | "forbidden" | "conflict" | "duplicate" | "locked" | "notfound" | "network" | "invalid" | "too_large" | "type" | "unavailable" | "unknown";
export class CloudError extends Error {
  constructor(public code: CloudErrorCode, message?: string) { super(message ?? CLOUD_MESSAGES[code]); this.name = "CloudError"; }
}
export const CLOUD_MESSAGES: Record<CloudErrorCode, string> = {
  unauthenticated: "Please sign in to save to your account.",
  forbidden: "That action is not allowed for your account.",
  conflict: "This gift was changed somewhere else more recently.",
  duplicate: "That already exists.",
  locked: "A published gift cannot be edited. Unpublish it first.",
  notfound: "We couldn't find that gift.",
  network: "We couldn't reach the server. Check your connection and try again. Your work is still saved on this device.",
  invalid: "Some details are not valid.",
  too_large: "That image is larger than 5 MB after processing. Please choose a smaller one.",
  type: "Please use a JPG, PNG or WebP image.",
  unavailable: "Cloud saving is not available right now.",
  unknown: "Something went wrong. Please try again.",
};

interface PgLike { code?: string; message?: string; status?: number; statusCode?: string | number }
/** Maps a Supabase/PostgREST/Storage error to a safe, user-facing CloudError. Raw database text is never shown. */
export function mapError(e: unknown): CloudError {
  if (e instanceof CloudError) return e;
  const x = (e ?? {}) as PgLike;
  const msg = String(x.message ?? "");
  if (/failed to fetch|networkerror|network request failed|load failed|fetch failed|aborted/i.test(msg)) return new CloudError("network");
  if (x.code === "42501" || /row-level security|permission denied/i.test(msg)) return new CloudError("forbidden");
  if (x.code === "23505" || /duplicate key|already exists/i.test(msg)) return new CloudError("duplicate");
  if (x.code === "23514" || x.code === "22P02" || x.code === "23503") return new CloudError("invalid");
  if (x.code === "PGRST116") return new CloudError("notfound");
  if (x.status === 401 || x.status === 403 || String(x.statusCode) === "401" || String(x.statusCode) === "403") return new CloudError(x.status === 401 || String(x.statusCode) === "401" ? "unauthenticated" : "forbidden");
  if (x.status === 413 || String(x.statusCode) === "413") return new CloudError("too_large");
  return new CloudError("unknown");
}
