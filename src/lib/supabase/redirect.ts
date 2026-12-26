/** Only same-site relative paths are accepted as a post-login destination (no open redirects). */
export function safeNext(raw: string | null | undefined, fallback: string): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\") || /[\u0000-\u001f]/.test(raw)) return fallback;
  return raw.length > 200 ? fallback : raw;
}
export const OTP_TYPES = ["email", "signup", "recovery", "email_change"] as const;
export type OtpType = (typeof OTP_TYPES)[number];
export const isOtpType = (v: string | null): v is OtpType => !!v && (OTP_TYPES as readonly string[]).includes(v);
export const defaultNextFor = (t: OtpType) => (t === "recovery" ? "/account/reset-password" : "/account/settings?confirmed=1");
