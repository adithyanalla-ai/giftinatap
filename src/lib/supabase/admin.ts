import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isAllowedSupabaseUrl } from "./config";

/**
 * Elevated client (BYPASSRLS). Server only, never imported by client code (`server-only` fails the build if it is).
 * Accepts `sb_secret_...` or the legacy service_role JWT in SUPABASE_SERVICE_ROLE_KEY. Use it ONLY for explicitly authorised
 * server operations: recipient resolution, protected publish/unpublish functions, RSVP insert, enquiries, the outbox, account deletion.
 * Ordinary customer reads and writes use the user-scoped clients so RLS keeps applying.
 */
let cached: SupabaseClient | null = null;
export function adminSupabase(): SupabaseClient | null {
  if (cached) return cached;
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !key || !isAllowedSupabaseUrl(url) || !(key.startsWith("sb_secret_") || /^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(key))) return null;
  cached = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  return cached;
}
