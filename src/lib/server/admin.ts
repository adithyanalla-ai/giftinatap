import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { fixturesAllowed } from "@/lib/gifts/repository";
import { publicCapabilities } from "@/lib/config";
import { currentUser } from "@/lib/supabase/server";
import { serverEnv } from "./env";

/**
 * Admin gate, decided on the SERVER for every request (hidden navigation is never the control).
 *  - "real":   accounts are on, the caller is signed in (verified with the Auth server), holds the `admin` or `support` role in
 *              `user_roles`, and (when ADMIN_EMAILS is set) their email is on that list. All reads then go through the CALLER'S own
 *              session, so the database's row-level security repeats the role check on every query.
 *  - "login":  accounts are on but nobody is signed in.
 *  - "demo":   only where fixtures are allowed (never production) and accounts are not configured: clearly labelled fixture rows.
 *  - "denied": everything else. There are no default credentials and no shared passwords.
 */
export type AdminRole = "admin" | "support";
export type AdminAccess =
  | { mode: "denied" } | { mode: "login" } | { mode: "demo" }
  | { mode: "real"; user: User; db: SupabaseClient; roles: AdminRole[] };

export const SUPPORT_SECTIONS = new Set(["overview", "customers", "gifts", "published", "enquiries", "entitlements", "storage"]);
export const emailAllowed = (email: string | undefined, list: string[]) => list.length === 0 || (!!email && list.includes(email.toLowerCase()));

export async function adminAccess(): Promise<AdminAccess> {
  if (publicCapabilities().auth) {
    const who = await currentUser();
    if (!who) return { mode: "login" };
    if (!emailAllowed(who.user.email, serverEnv().adminEmails)) return { mode: "denied" };
    const r = await who.db.from("user_roles").select("role").eq("user_id", who.user.id);
    if (r.error) return { mode: "denied" };
    const roles = ((r.data ?? []) as { role: string }[]).map((x) => x.role).filter((x): x is AdminRole => x === "admin" || x === "support");
    return roles.length ? { mode: "real", user: who.user, db: who.db, roles } : { mode: "denied" };
  }
  return fixturesAllowed() ? { mode: "demo" } : { mode: "denied" };
}
