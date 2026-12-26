import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/supabase/redirect";
import { serverSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** PKCE return path (`?code=`), used when an email template uses Supabase's default confirmation URL. */
export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const code = url.searchParams.get("code");
  const fail = (c: string) => NextResponse.redirect(new URL(`/account/sign-in?error=${c}`, url), { headers: { "Cache-Control": "no-store" } });
  if (!code || code.length > 200) return fail("link");
  const db = await serverSupabase();
  if (!db) return fail("unavailable");
  const { error } = await db.auth.exchangeCodeForSession(code);
  if (error) return fail("expired");
  return NextResponse.redirect(new URL(safeNext(url.searchParams.get("next"), "/account/settings?confirmed=1"), url), { headers: { "Cache-Control": "no-store" } });
}
