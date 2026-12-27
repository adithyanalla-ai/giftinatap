import { adminSupabase } from "@/lib/supabase/admin";
import { json } from "@/lib/server/http";
import { reportLibrary, sweepLibrary } from "@/lib/server/media";
import { cronAuthorised } from "@/lib/submissions/outbox";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Scheduled cleanup (Supabase Cron or any scheduler, Bearer CRON_SECRET): removes objects whose rows are gone and abandoned pending uploads. */
export async function GET(req: Request) {
  if (!cronAuthorised(req.headers.get("authorization"), process.env.CRON_SECRET)) return json({ ok: false, code: "unauthorized", message: "Not authorised." }, 401);
  const admin = adminSupabase();
  if (!admin) return json({ ok: false, code: "unavailable", message: "Not configured." }, 503);
  // Destructive cleanup is OFF unless the owner sets MEDIA_CLEANUP_ENABLED=true; until then this endpoint only reports.
  if (process.env.MEDIA_CLEANUP_ENABLED !== "true") return json({ ok: true, ...(await reportLibrary(admin)) });
  const r = await sweepLibrary(admin);
  return json({ ok: true, ...r });
}
