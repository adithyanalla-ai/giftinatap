"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { publicSupabaseConfig } from "./config";

let client: SupabaseClient | null = null;

/** User-scoped browser client. Uses the publishable key; every query runs as the signed-in customer, so RLS and column grants apply. */
export function browserSupabase(): SupabaseClient | null {
  if (client) return client;
  const c = publicSupabaseConfig();
  if (!c) return null;
  client = createBrowserClient(c.url, c.key);
  return client;
}
