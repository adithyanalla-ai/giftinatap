/**
 * Authentication service (browser). Backed by Supabase Auth through the cookie-based session client.
 * Honest by construction: until accounts are configured AND switched on, every method rejects with `AuthUnavailableError` and
 * `session()` is null, so the interface can never show someone as signed in. No password or token is ever stored by this app code.
 */
import { publicCapabilities } from "./config";
import { browserSupabase } from "./supabase/browser";
import { authRedirectBase } from "./supabase/redirect";

export interface Session { userId: string; email: string; emailVerified: boolean }
export class AuthUnavailableError extends Error { constructor() { super("Accounts are not enabled yet."); this.name = "AuthUnavailableError"; } }
/** A failure whose message is safe and helpful to show as-is. */
export class AuthFailure extends Error { constructor(message: string, public code: string) { super(message); this.name = "AuthFailure"; } }

export interface AuthService {
  available(): boolean;
  session(): Promise<Session | null>;
  signUp(email: string, password: string): Promise<void>;
  signIn(email: string, password: string): Promise<void>;
  resendVerification(email: string): Promise<void>;
  requestPasswordReset(email: string): Promise<void>;
  updatePassword(newPassword: string): Promise<void>;
  signOut(): Promise<void>;
  deleteAccount(opts?: { unpublish?: boolean }): Promise<void>;
}

const MESSAGES: Record<string, string> = {
  invalid_credentials: "That email and password don't match. Check them and try again, or reset your password.",
  email_not_confirmed: "Please confirm your email first. We can send the link again from the “Verify your email” page.",
  weak_password: "Choose a stronger password: at least 10 characters that are not easy to guess.",
  same_password: "Choose a password that is different from your current one.",
  signup_disabled: "New registrations are paused right now. Please try again later.",
  over_email_send_rate_limit: "We've sent several emails to this address recently. Please wait a few minutes and try again.",
  over_request_rate_limit: "Too many attempts. Please wait a few minutes and try again.",
  email_address_invalid: "That email address doesn't look right.",
  validation_failed: "Some details are not valid. Please check and try again.",
  session_not_found: "Your sign-in link has expired. Request a new one.",
  otp_expired: "That link has expired. Request a new one.",
  user_banned: "This account cannot sign in. Please contact support.",
};
type AuthErr = { code?: string; message?: string; status?: number } | null | undefined;
export function friendlyAuthError(e: AuthErr): AuthFailure {
  const code = e?.code ?? "unknown";
  if (/failed to fetch|network|load failed/i.test(e?.message ?? "")) return new AuthFailure("We couldn't reach the server. Check your connection and try again.", "network");
  if (e?.status === 429) return new AuthFailure(MESSAGES.over_request_rate_limit!, "over_request_rate_limit");
  return new AuthFailure(MESSAGES[code] ?? "Something went wrong. Please try again.", code);
}

const origin = () => (typeof window === "undefined" ? "" : authRedirectBase(window.location.origin, process.env.NEXT_PUBLIC_SITE_URL, process.env.NEXT_PUBLIC_VERCEL_ENV));
const client = () => { const c = publicCapabilities().auth ? browserSupabase() : null; if (!c) throw new AuthUnavailableError(); return c; };

export const authService: AuthService = {
  available: () => publicCapabilities().auth && !!browserSupabase(),
  async session() {
    if (!this.available()) return null;
    const { data, error } = await client().auth.getUser(); // validated with the Auth server, not just read from the cookie
    if (error || !data.user) return null;
    return { userId: data.user.id, email: data.user.email ?? "", emailVerified: !!data.user.email_confirmed_at };
  },
  async signUp(email, password) {
    const { error } = await client().auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: `${origin()}/auth/confirm` } });
    if (error) throw friendlyAuthError(error);
  },
  async signIn(email, password) {
    const { error } = await client().auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw friendlyAuthError(error);
  },
  async resendVerification(email) {
    const { error } = await client().auth.resend({ type: "signup", email: email.trim(), options: { emailRedirectTo: `${origin()}/auth/confirm` } });
    if (error) throw friendlyAuthError(error);
  },
  async requestPasswordReset(email) {
    const { error } = await client().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${origin()}/auth/confirm` });
    if (error) throw friendlyAuthError(error);
  },
  async updatePassword(newPassword) {
    const c = client();
    const { data } = await c.auth.getUser();
    if (!data.user) throw new AuthFailure("Your reset link has expired or was already used. Request a new one.", "session_not_found");
    const { error } = await c.auth.updateUser({ password: newPassword });
    if (error) throw friendlyAuthError(error);
  },
  async signOut() {
    const { error } = await client().auth.signOut();
    if (error) throw friendlyAuthError(error);
  },
  async deleteAccount(opts = {}) {
    client();
    const r = await fetch("/api/account/delete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: "DELETE", unpublish: opts.unpublish === true }) });
    const j = (await r.json().catch(() => ({}))) as { message?: string; code?: string };
    if (!r.ok) throw new AuthFailure(j.message ?? "We couldn't delete the account. Please try again.", j.code ?? "delete_failed");
    await client().auth.signOut().catch(() => {});   // the server already ended every session by deleting the user; this clears this browser
  },
};

export const validateEmail = (v: string) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) && v.length <= 254 ? null : "Enter a valid email address.");
export const validatePassword = (v: string) => (v.length < 10 ? "Use at least 10 characters." : v.length > 128 ? "Use at most 128 characters." : null);
