/** Only same-site relative paths are accepted as a post-login destination (no open redirects). */
export function safeNext(raw: string | null | undefined, fallback: string): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\") || /[\u0000-\u001f]/.test(raw)) return fallback;
  return raw.length > 200 ? fallback : raw;
}
export const OTP_TYPES = ["email", "signup", "recovery", "email_change"] as const;
export type OtpType = (typeof OTP_TYPES)[number];
export const isOtpType = (v: string | null): v is OtpType => !!v && (OTP_TYPES as readonly string[]).includes(v);
export const defaultNextFor = (t: OtpType) => (t === "recovery" ? "/account/reset-password" : "/account/settings?confirmed=1");

/**
 * Origin used inside authentication emails (confirm, resend, password reset).
 *  - Production deployment with a configured canonical site URL: ALWAYS the canonical origin, so a customer who signed up on a temporary
 *    deployment address or an alias still receives links that open on the official domain.
 *  - Preview deployments and local development: the page's own origin, so Preview testing keeps working.
 * Nothing here is user input: `siteUrl` and `vercelEnv` come from build-time configuration. Supabase still enforces its own redirect
 * allow-list; this only chooses which allowed address is requested.
 */
export function authRedirectBase(pageOrigin: string, siteUrl?: string, vercelEnv?: string): string {
  const canon = canonicalOrigin(siteUrl);
  if (vercelEnv === "production" && canon) return canon;
  return pageOrigin;
}
function canonicalOrigin(raw?: string): string | null {
  if (!raw) return null;
  try { const u = new URL(raw); return u.protocol === "https:" && !u.username && !u.password ? u.origin : null; } catch { return null; }
}
