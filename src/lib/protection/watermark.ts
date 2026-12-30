import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { parsePreviewName } from "./names";

const ROOT = path.join(process.cwd(), "protected-assets", "thumbnails");
const cache = new Map<string, Buffer>();
const MAX_CACHE = 48;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Tiled, rotated brand watermark sized relative to the image so it reads the same on every width. */
export function watermarkSvg(w: number, h: number, label = "TAP FOR SURPRISE · PREVIEW"): Buffer {
  const fs = Math.max(11, Math.round(w * 0.032));
  const tw = Math.round(fs * label.length * 0.78), th = Math.round(fs * 4.2);
  const text = (dx: number, fill: string, op: number) => `<text x="${tw / 2 + dx}" y="${th / 2 + dx}" text-anchor="middle" font-family="Georgia, 'DejaVu Serif', serif" font-style="italic" font-size="${fs}" letter-spacing="${(fs * 0.12).toFixed(1)}" fill="${fill}" fill-opacity="${op}">${esc(label)}</text>`;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><pattern id="p" width="${tw}" height="${th}" patternUnits="userSpaceOnUse" patternTransform="rotate(-24)">${text(1, "#FFF8F0", 0.3)}${text(0, "#6B3657", 0.26)}</pattern></defs><rect width="100%" height="100%" fill="url(#p)"/></svg>`);
}

/** Reads the PRIVATE original (outside /public), applies the watermark, re-encodes. Never returns or exposes the source file. */
export async function renderProtectedThumbnail(name: string): Promise<Buffer | null> {
  const p = parsePreviewName(name);
  if (!p) return null;
  const hit = cache.get(name);
  if (hit) return hit;
  let src: Buffer;
  try { src = await readFile(path.join(ROOT, name)); } catch { return null; }
  const meta = await sharp(src).metadata();
  const w = meta.width ?? p.width, h = meta.height ?? Math.round(p.width * 0.75);
  const out = await sharp(src).composite([{ input: watermarkSvg(w, h), top: 0, left: 0 }]).webp({ quality: 80 }).toBuffer();
  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value as string);
  cache.set(name, out);
  return out;
}
