import { adminSupabase } from "@/lib/supabase/admin";
import { currentUser } from "@/lib/supabase/server";
import { json, readJson, crossSiteRefused, crossSite } from "@/lib/server/http";
import { sweepLibrary } from "@/lib/server/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Permanent account deletion, in two explicit steps.
 *  GET  -> what exists on this account (counts only), so the confirmation screen can state exactly what will be removed.
 *  POST -> performs it. Requires the typed word DELETE. A customer with PUBLISHED gifts must explicitly agree to unpublish them (their media
 *          is never silently deleted while a live link still shows it). A customer with ORDER records is refused: orders reference the
 *          account with ON DELETE RESTRICT so financial records are not destroyed; closing such an account is a support action that needs
 *          the owner-approved retention policy (docs/v5.4-integration.md).
 * Order of work: unpublish (if agreed) -> read the legacy photo paths -> delete the auth user (the database cascade removes profile, drafts,
 * snapshots, pack workspaces and media rows, and queues every library object for removal) -> only then remove files. Files are never
 * removed before the account row is gone, so a failed deletion cannot leave a gift pointing at missing files.
 */
export async function GET() {
  const who = await currentUser();
  if (!who) return json({ ok: false, code: "unauthenticated", message: "Please sign in again." }, 401);
  const db = who.db;
  const count = async (t: string) => { const r = await db.from(t).select("id", { count: "exact", head: true }); return r.error ? null : r.count ?? 0; };
  const [gifts, orders, packs, assets, published] = await Promise.all([
    count("gifts"), count("orders"), count("pack_workspaces"),
    who.db.from("media_assets").select("bytes").limit(1000),
    who.db.from("gifts").select("id", { count: "exact", head: true }).eq("status", "published"),
  ]);
  if (gifts === null || orders === null || packs === null || assets.error || published.error) return json({ ok: false, code: "unavailable", message: "We couldn't check your account. Please try again." }, 503);
  const rows = (assets.data ?? []) as { bytes: number | string }[];
  return json({ ok: true, gifts, published: published.count ?? 0, packs, media: { count: rows.length, bytes: rows.reduce((n, r) => n + Number(r.bytes), 0) }, orders });
}

export async function POST(req: Request) {
  if (crossSiteRefused(req)) return crossSite();
  const who = await currentUser();
  if (!who) return json({ ok: false, code: "unauthenticated", message: "Please sign in again to delete your account." }, 401);
  const body = await readJson(req, 512);
  if (!body || body.confirm !== "DELETE") return json({ ok: false, code: "bad_request", message: "Typing DELETE is required to confirm." }, 400);
  const admin = adminSupabase();
  if (!admin) return json({ ok: false, code: "unavailable", message: "Account deletion is not available right now." }, 503);
  const uid = who.user.id;

  const orders = await who.db.from("orders").select("id", { count: "exact", head: true });
  if (orders.error) return json({ ok: false, code: "unavailable", message: "We couldn't check your account. Please try again." }, 503);
  if ((orders.count ?? 0) > 0) return json({ ok: false, code: "has_orders", message: "This account has order records that we must keep. Please contact support to close it. Nothing was deleted." }, 409);

  const pub = await who.db.from("gifts").select("id").eq("status", "published");
  if (pub.error) return json({ ok: false, code: "unavailable", message: "We couldn't check your account. Please try again." }, 503);
  const live = (pub.data ?? []) as { id: string }[];
  if (live.length && body.unpublish !== true) return json({ ok: false, code: "has_published", published: live.length, message: `You have ${live.length} published gift${live.length === 1 ? "" : "s"}. Deleting your account would stop ${live.length === 1 ? "its link" : "their links"} working and remove the media they show. Confirm that you want to unpublish and delete.` }, 409);

  const legacy = await who.db.from("gift_media").select("storage_path");
  if (legacy.error) return json({ ok: false, code: "unavailable", message: "We couldn't check your account. Please try again." }, 503);
  const legacyPaths = ((legacy.data ?? []) as { storage_path: string }[]).map((r) => r.storage_path).filter((p) => p.startsWith(`${uid}/`));

  for (const g of live) {
    const u = await admin.rpc("unpublish_gift", { p_gift: g.id, p_actor: uid });
    if (u.error) return json({ ok: false, code: "failed", message: "We couldn't unpublish your gifts, so nothing was deleted. Please try again." }, 500);
  }
  const del = await admin.auth.admin.deleteUser(uid);
  if (del.error) return json({ ok: false, code: "failed", message: live.length ? "We couldn't delete the account. Your gifts were unpublished but nothing else was removed; please try again." : "We couldn't delete the account. Nothing was removed; please try again." }, 500);

  // The account is gone: now remove files. Legacy photo objects are queued like library objects so a failure here is retried by the sweep.
  if (legacyPaths.length) await admin.from("media_deletions").upsert(legacyPaths.map((p) => ({ storage_path: p, bucket: "gift-media" })), { onConflict: "storage_path", ignoreDuplicates: true });
  await sweepLibrary(admin).catch(() => {});
  return json({ ok: true });
}
