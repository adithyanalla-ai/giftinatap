import { TEMPLATES } from "@/lib/templates/registry";

/** Widths the storefront asks for. Anything else is refused, so a request can never name an arbitrary file. */
export const PREVIEW_WIDTHS = [480, 800, 1200] as const;
const IDS = new Set<string>(TEMPLATES.map((t) => t.id));

/**
 * Parses "<template-id>-<width>.webp". Returns null for anything that is not exactly a known template and an allowed width.
 * The strict pattern (no slashes, no dots except the extension) also makes path traversal impossible.
 */
export function parsePreviewName(name: string): { id: string; width: number } | null {
  const m = /^([a-z0-9]+(?:-[a-z0-9]+)*)-(480|800|1200)\.webp$/.exec(name);
  if (!m || !IDS.has(m[1] ?? "")) return null;
  return { id: m[1] as string, width: Number(m[2]) };
}
