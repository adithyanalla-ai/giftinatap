import { adminSupabase } from "@/lib/supabase/admin";
import { currentUser } from "@/lib/supabase/server";
import { publicCapabilities } from "@/lib/config";
import { json, crossSiteRefused, crossSite } from "@/lib/server/http";
import { rateLimitedAt } from "@/lib/submissions/guard";
import { AUDIO_REMOVED_MESSAGE } from "@/lib/media/policy";
import { LIBRARY_BUCKET, storageReader, verifyUpload, type AssetRow } from "@/lib/server/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Called by the browser after it uploaded an object. The customer is verified with the Auth server and the row is read through THEIR
 * session (row-level security), so only the owner can verify their own upload. The server then reads the real object and, only if its
 * size and first bytes match, marks the row ready. A rejected upload is removed (object and row) so nothing unverified lingers.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (crossSiteRefused(req)) return crossSite();
  const { id } = await ctx.params;
  if (!UUID.test(id)) return json({ ok: false, code: "bad_request", message: "That media id is not valid." }, 400);
  if (!publicCapabilities().mediaLibrary) return json({ ok: false, code: "unavailable", message: "My Media is not switched on yet." }, 503);
  const who = await currentUser();
  if (!who) return json({ ok: false, code: "unauthenticated", message: "Please sign in again." }, 401);
  if (rateLimitedAt(`verify:${who.user.id}`, 60)) return json({ ok: false, code: "rate_limited", message: "Too many uploads at once. Please wait a moment." }, 429);
  const admin = adminSupabase();
  if (!admin) return json({ ok: false, code: "unavailable", message: "Media checking is not available right now." }, 503);

  const r = await who.db.from("media_assets").select("id, owner_id, kind, mime, bytes, storage_path, status").eq("id", id).maybeSingle();
  if (r.error) return json({ ok: false, code: "unavailable", message: "We couldn't find that upload. Please try again." }, 503);
  const row = r.data as AssetRow | null;
  if (!row || row.owner_id !== who.user.id) return json({ ok: false, code: "not_found", message: "We couldn't find that upload in your account." }, 404);

  // V6.0.1: audio is not accepted. A pending audio row (made by a direct request) is removed, never marked ready.
  if (row.kind !== "image" && row.kind !== "video") {
    await admin.storage.from(LIBRARY_BUCKET).remove([row.storage_path]);
    await admin.from("media_assets").delete().eq("id", id).eq("status", "pending");
    return json({ ok: false, code: "type", message: AUDIO_REMOVED_MESSAGE }, 422);
  }
  const out = await verifyUpload(row, storageReader(admin));
  if (out.ok) {
    if (!out.already) {
      const u = await admin.from("media_assets").update({ status: "ready", verified_at: new Date().toISOString() }).eq("id", id).eq("owner_id", who.user.id).eq("status", "pending");
      if (u.error) return json({ ok: false, code: "unavailable", message: "We couldn't finish saving that upload. Please try again." }, 503);
    }
    return json({ ok: true });
  }
  if (out.code === "invalid" || out.code === "size_mismatch") {
    await admin.storage.from(LIBRARY_BUCKET).remove([row.storage_path]);
    await admin.from("media_assets").delete().eq("id", id).eq("status", "pending");
  }
  return json({ ok: false, code: out.code, message: out.message }, out.code === "unavailable" ? 503 : 422);
}
