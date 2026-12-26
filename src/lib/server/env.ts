import "server-only";

/**
 * Server-only environment. Validates names and shapes WITHOUT ever echoing values.
 * The app builds and runs with none of these set; `serverCapabilities()` then reports false.
 */
const val = (k: string) => (process.env[k] ?? "").trim();

export interface ServerEnv {
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  razorpayKeyId: string;
  razorpayKeySecret: string;
  razorpayWebhookSecret: string;
  razorpayMode: "test" | "live" | "unset";
  adminEmails: string[];
}

export function serverEnv(): ServerEnv {
  const keyId = val("RAZORPAY_KEY_ID");
  return {
    supabaseUrl: val("SUPABASE_URL") || val("NEXT_PUBLIC_SUPABASE_URL"),
    supabaseServiceRoleKey: val("SUPABASE_SERVICE_ROLE_KEY"),
    razorpayKeyId: keyId,
    razorpayKeySecret: val("RAZORPAY_KEY_SECRET"),
    razorpayWebhookSecret: val("RAZORPAY_WEBHOOK_SECRET"),
    razorpayMode: keyId.startsWith("rzp_live_") ? "live" : keyId.startsWith("rzp_test_") ? "test" : "unset",
    adminEmails: val("ADMIN_EMAILS").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean),
  };
}

export function serverCapabilities() {
  const e = serverEnv();
  const db = !!e.supabaseUrl && !!e.supabaseServiceRoleKey;
  const pay = !!e.razorpayKeyId && !!e.razorpayKeySecret && !!e.razorpayWebhookSecret;
  return { database: db, payments: pay, mode: e.razorpayMode };
}

/** Names of required variables that are missing, for startup diagnostics (never values). */
export function missingEnv(): string[] {
  // SUPABASE_URL may be omitted when NEXT_PUBLIC_SUPABASE_URL is set (the server falls back to it).
  return ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"].filter((k) => !val(k) && !(k === "SUPABASE_URL" && val("NEXT_PUBLIC_SUPABASE_URL")));
}
