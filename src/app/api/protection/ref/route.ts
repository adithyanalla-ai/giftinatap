import { currentUser } from "@/lib/supabase/server";
import { json } from "@/lib/server/http";
import { safeRef } from "@/lib/protection/ref";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The signed-in visitor's opaque watermark reference (or null). Never returns the email address or the account id. */
export async function GET() {
  const who = await currentUser().catch(() => null);
  return json({ ok: true, ref: who ? safeRef(who.user.id) : null });
}
