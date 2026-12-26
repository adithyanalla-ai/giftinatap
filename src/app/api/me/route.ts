import { publicCapabilities } from "@/lib/config";
import { currentUser } from "@/lib/supabase/server";
import { adminAccess } from "@/lib/server/admin";
import { json } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Who is asking, for the header and personalised screens. The administrator flag is decided HERE, on the server, from the user_roles table
 * (and ADMIN_EMAILS when set); it only controls whether a menu link is shown. /admin repeats the check on every request, so this answer
 * is never the security control. Returns no email, tokens or other personal data beyond the customer's own chosen display name.
 */
export async function GET() {
  if (!publicCapabilities().auth) return json({ ok: true, signedIn: false, available: false });
  const who = await currentUser();
  if (!who) return json({ ok: true, signedIn: false, available: true });
  const [p, a] = await Promise.all([
    who.db.from("profiles").select("display_name").eq("id", who.user.id).maybeSingle(),
    adminAccess(),
  ]);
  const name = ((p.data as { display_name?: string | null } | null)?.display_name ?? "").trim().slice(0, 80);
  return json({ ok: true, signedIn: true, available: true, userId: who.user.id, displayName: name || null, isAdmin: a.mode === "real" });
}
