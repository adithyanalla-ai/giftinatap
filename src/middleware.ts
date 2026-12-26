import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publicSupabaseConfig } from "@/lib/supabase/config";

/**
 * Session refresh + route protection. Does nothing unless accounts are configured AND switched on, so the
 * public site, templates and recipient links are untouched. The cookie refresh keeps persistent sessions alive.
 * Authorisation of data is NOT decided here: RLS, grants and server checks are the real gates.
 */
const PROTECTED = [/^\/account\/(settings|overview|media|receipts|profile|privacy|help)(\/|$)/, /^\/orders(\/|$)/]; // /gifts and /create stay public: local drafts work without an account

export async function middleware(req: NextRequest) {
  const cfg = publicSupabaseConfig();
  if (!cfg || process.env.NEXT_PUBLIC_AUTH_ENABLED !== "true") return NextResponse.next();
  let res = NextResponse.next({ request: req });
  const db = createServerClient(cfg.url, cfg.key, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await db.auth.getUser();
  if (!data.user && PROTECTED.some((r) => r.test(req.nextUrl.pathname))) {
    const to = new URL("/account/sign-in", req.url);
    to.searchParams.set("next", req.nextUrl.pathname + req.nextUrl.search);
    return NextResponse.redirect(to);
  }
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}

export const config = { matcher: ["/account/:path*", "/gifts/:path*", "/orders/:path*", "/auth/:path*", "/admin/:path*", "/api/gifts/:path*", "/api/account/:path*"] };
