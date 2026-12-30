import { renderProtectedThumbnail } from "@/lib/protection/watermark";
import { parsePreviewName } from "@/lib/protection/names";
import { rateLimitedAt } from "@/lib/submissions/guard";

export const runtime = "nodejs";

/**
 * Watermarked template preview images. The originals live in /protected-assets (not /public), so there is no public URL for them;
 * this route is the only way to see a thumbnail, and it only ever returns the watermarked, already-downscaled rendition.
 */
export async function GET(req: Request, ctx: { params: Promise<{ name: string }> }) {
  const { name } = await ctx.params;
  if (!parsePreviewName(name)) return new Response("Not found", { status: 404, headers: { "Cache-Control": "public, max-age=300" } });
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "unknown";
  if (rateLimitedAt(`img:${ip}`, 900)) return new Response("Too many image requests. Please wait a few minutes.", { status: 429, headers: { "Retry-After": "600", "Cache-Control": "no-store" } });
  const buf = await renderProtectedThumbnail(name);
  if (!buf) return new Response("Not found", { status: 404, headers: { "Cache-Control": "public, max-age=300" } });
  return new Response(new Uint8Array(buf), {
    headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800", "X-Content-Type-Options": "nosniff", "X-Watermarked": "1", "Content-Disposition": 'inline; filename="tap-for-surprise-preview.webp"' },
  });
}
