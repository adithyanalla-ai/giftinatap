/**
 * Capability states. Every flag is derived from real configuration, never assumed.
 * `publicCapabilities` is safe for the browser (only NEXT_PUBLIC_* values).
 * Server-only secrets are read in `src/lib/server/env.ts` and never imported by client code.
 */
export interface Capabilities {
  auth: boolean;
  database: boolean;
  storage: boolean;
  payments: boolean;
  /** Publishing needs auth + database + storage. The paid-entitlement requirement is enforced server side in the database, so it does not depend on the payments flag. */
  publishing: boolean;
  /** My Media library (needs migration 0007 applied). Requires auth + database + storage. */
  mediaLibrary: boolean;
}

const on = (v: string | undefined) => !!v && v.trim().length > 0;

/** Browser-safe view: whether the public client keys exist AND the owner has enabled each feature. */
export function publicCapabilities(): Capabilities {
  const supabase = on(process.env.NEXT_PUBLIC_SUPABASE_URL) && on(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const auth = supabase && process.env.NEXT_PUBLIC_AUTH_ENABLED === "true";
  const database = supabase && process.env.NEXT_PUBLIC_DATABASE_ENABLED === "true";
  const storage = supabase && process.env.NEXT_PUBLIC_STORAGE_ENABLED === "true";
  const payments = on(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID) && process.env.NEXT_PUBLIC_PAYMENTS_ENABLED === "true";
  const publishing = auth && database && storage && process.env.NEXT_PUBLIC_PUBLISHING_ENABLED === "true";
  const mediaLibrary = auth && database && storage && process.env.NEXT_PUBLIC_MEDIA_LIBRARY_ENABLED === "true";
  return { auth, database, storage, payments, publishing, mediaLibrary };
}

export const CAPABILITY_LABELS: Record<keyof Capabilities, string> = {
  auth: "Accounts and sign in",
  database: "Saving gifts to your account",
  storage: "Cloud photo storage",
  payments: "Online payment",
  publishing: "Publishing and share links",
  mediaLibrary: "My Media library",
};

export const unavailableCopy = (cap: keyof Capabilities) => `${CAPABILITY_LABELS[cap]} will be switched on after launch setup. Nothing is lost: your drafts stay on this device.`;

/** True when the PUBLIC Razorpay key is a test key: the checkout shows a clear "Test mode" notice. (A public key id is not a secret.) */
export const paymentsTestMode = (): boolean => (process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ?? "").trim().startsWith("rzp_test_");
