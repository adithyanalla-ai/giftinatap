import { authRedirectBase } from "@/lib/supabase/redirect";

/** A gift link is always `<origin>/g/<unguessable slug>`. */
export const GIFT_SLUG_RE = /^[A-Za-z0-9_-]{8,64}$/;

/**
 * The address a customer is told to share.
 *  - Production deployment with a configured canonical site URL: ALWAYS the canonical origin (never a Vercel deployment address or a
 *    www/apex alias the customer happened to be using), so every shared link is on the official domain.
 *  - Preview deployments and local development: the page's own origin, so Preview testing opens the Preview.
 * Returns null for a malformed slug, so a bad value can never be turned into a link.
 */
export function buildGiftUrl(slug: string | null | undefined, pageOrigin: string, siteUrl?: string, vercelEnv?: string): string | null {
  if (!slug || !GIFT_SLUG_RE.test(slug)) return null;
  const base = authRedirectBase(pageOrigin, siteUrl, vercelEnv).replace(/\/$/, "");
  if (!base) return null;
  return `${base}/g/${slug}`;
}

/** Browser helper: the share link for a slug, using the build-time canonical settings. */
export const giftUrl = (slug: string | null | undefined): string | null =>
  typeof window === "undefined" ? null : buildGiftUrl(slug, window.location.origin, process.env.NEXT_PUBLIC_SITE_URL, process.env.NEXT_PUBLIC_VERCEL_ENV);
