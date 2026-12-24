import { adminSupabase } from "@/lib/supabase/admin";
import { currentUser } from "@/lib/supabase/server";
import { json, readJson } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const BUCKET = "gift-media";

/**
 * Permanent account deletion. The signed-in customer is verified with the Auth server; the elevated client is used only to remove
 * this customer's own storage objects and auth record. Accounts with order records cannot be deleted automatically (the database keeps
 * financial records: orders reference the owner with ON DELETE RESTRICT), so that case is reported honestly rather than forced.
 */
export async function POST(req: Request) {
  const who = await currentUser();
  if (!who) return json({ ok: false, code: "unauthenticated", message: "Please sign in again to delete your account." }, 401);
  const body = await readJson(req, 512);
  if (!body || body.confirm !== "DELETE") return json({ ok: false, code: "bad_request", message: "Confirmation is required." }, 400);
  const admin = adminSupabase();
  if (!admin) return json({ ok: false, code: "unavailable", message: "Account deletion is not available right now." }, 503);
  const uid = who.user.id;

  const orders = await who.db.from("orders").select("id", { count: "exact", head: true });
  if (orders.error) return json({ ok: false, code: "unavailable", message: "We couldn't check your account. Please try again." }, 503);
  if ((orders.count ?? 0) > 0) return json({ ok: false, code: "has_orders", message: "This account has order records that we must keep. Please contact support to close it." }, 409);

  const gifts = await who.db.from("gifts").select("id");
  for (const g of gifts.data ?? []) {
    const list = await admin.storage.from(BUCKET).list(`${uid}/${(g as { id: string }).id}`, { limit: 1000 });
    const names = (list.data ?? []).map((o) => `${uid}/${(g as { id: string }).id}/${o.name}`);
    if (names.length) await admin.storage.from(BUCKET).remove(names);
  }
  const del = await admin.auth.admin.deleteUser(uid);
  if (del.error) return json({ ok: false, code: "failed", message: "We couldn't delete the account. Nothing further was removed; please try again." }, 500);
  return json({ ok: true });
}
