import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { publicSupabaseConfig } from "./config";

/** User-scoped server client (reads the session cookie). Database access through it is still restricted by RLS and grants. */
export async function serverSupabase(): Promise<SupabaseClient | null> {
  const c = publicSupabaseConfig();
  if (!c) return null;
  const store = await cookies();
  return createServerClient(c.url, c.key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => { try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch { /* called from a Server Component: the middleware refreshes the session instead */ } },
    },
  });
}

/** The verified user for this request (validated with the Auth server, never trusted from the cookie alone), or null. */
export async function currentUser(): Promise<{ user: User; db: SupabaseClient } | null> {
  const db = await serverSupabase();
  if (!db) return null;
  const { data, error } = await db.auth.getUser();
  return error || !data.user ? null : { user: data.user, db };
}
