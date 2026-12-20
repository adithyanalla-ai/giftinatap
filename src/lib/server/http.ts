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
