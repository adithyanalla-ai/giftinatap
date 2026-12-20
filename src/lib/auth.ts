/**
 * Authentication seam (Supabase Auth later). No passwords or tokens are ever stored in the browser by this app code;
 * the Supabase client manages its own httpOnly/secure session when enabled.
 * Until configured, every method rejects and `session()` is always null, so the UI can never show someone as signed in.
 */
import { publicCapabilities } from "./config";

export interface Session { userId: string; email: string; emailVerified: boolean }
export class AuthUnavailableError extends Error { constructor() { super("Accounts are not enabled yet."); this.name = "AuthUnavailableError"; } }

export interface AuthService {
  available(): boolean;
  session(): Promise<Session | null>;
  signUp(email: string, password: string): Promise<void>;
  signIn(email: string, password: string): Promise<void>;
  resendVerification(email: string): Promise<void>;
  requestPasswordReset(email: string): Promise<void>;
  updatePassword(newPassword: string): Promise<void>;
  signOut(): Promise<void>;
  deleteAccount(): Promise<void>;
}

const no = () => Promise.reject(new AuthUnavailableError());
export const authService: AuthService = {
  available: () => publicCapabilities().auth,
  session: async () => null,
  signUp: no, signIn: no, resendVerification: no, requestPasswordReset: no, updatePassword: no, signOut: no, deleteAccount: no,
};

export const validateEmail = (v: string) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) && v.length <= 254 ? null : "Enter a valid email address.");
export const validatePassword = (v: string) => (v.length < 10 ? "Use at least 10 characters." : v.length > 128 ? "Use at most 128 characters." : null);
