import { NextResponse, type NextRequest } from "next/server";
import { defaultNextFor, isOtpType, safeNext } from "@/lib/supabase/redirect";
import { serverSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Email link target for sign-up confirmation, password recovery and email change (Supabase email templates point here).
 * Verifies the one-time token hash, sets the session cookie and redirects to a fixed, same-site destination.
 */
export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const type = url.searchParams.get("type");
  const hash = url.searchParams.get("token_hash");
  const fail = (code: string) => NextResponse.redirect(new URL(`/account/sign-in?error=${code}`, url), { headers: { "Cache-Control": "no-store" } });
  if (!isOtpType(type) || !hash || hash.length > 200) return fail("link");
  const db = await serverSupabase();
  if (!db) return fail("unavailable");
  const { error } = await db.auth.verifyOtp({ type: type === "signup" ? "email" : type, token_hash: hash });
  if (error) return fail("expired");
  const dest = safeNext(url.searchParams.get("next"), defaultNextFor(type));
  return NextResponse.redirect(new URL(dest, url), { headers: { "Cache-Control": "no-store" } });
}
