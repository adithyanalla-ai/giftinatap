import "server-only";
import { NextResponse } from "next/server";

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
export const unavailable = (code: string, message: string) => json({ ok: false, code, message }, 503);
export const badRequest = (message: string) => json({ ok: false, code: "bad_request", message }, 400);

/** Reads a small JSON body safely. Returns null when it is missing, malformed or too large. */
export async function readJson(req: Request, max = 16_384): Promise<Record<string, unknown> | null> {
  const text = await req.text();
  if (text.length > max) return null;
  try { const v = JSON.parse(text); return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null; } catch { return null; }
}

/**
 * Defence in depth against cross-site request forgery for routes that act on a signed-in customer's behalf. (Session cookies are already
 * SameSite=Lax; this additionally refuses a browser request whose Origin is a different site, or that the browser itself labels cross-site.)
 * Non-browser callers send neither header and are unaffected: they have no ambient cookie to abuse.
 */
export function crossSiteRefused(req: Request): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (origin && origin !== "null") { try { if (host && new URL(origin).host !== host) return true; } catch { return true; } }
  else if (origin === "null") return true;
  return req.headers.get("sec-fetch-site") === "cross-site";
}
export const crossSite = () => json({ ok: false, code: "cross_site", message: "That request did not come from this site." }, 403);
