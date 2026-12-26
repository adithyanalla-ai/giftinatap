/**
 * Public Supabase configuration (safe for the browser). Accepts both key families without assuming either:
 *  - publishable keys  `sb_publishable_...`  (what the owner configured)
 *  - legacy anon JWTs   `eyJ...`
 * The variable NAME stays NEXT_PUBLIC_SUPABASE_ANON_KEY so no Vercel change is needed. Values are validated by shape and never logged.
 * NEXT_PUBLIC_* variables must be read with a literal `process.env.NAME` so the bundler can inline them.
 */
export type PublicKeyKind = "publishable" | "legacy-jwt";
export interface PublicSupabaseConfig { url: string; key: string; keyKind: PublicKeyKind }

export function classifyPublicKey(key: string): PublicKeyKind | null {
  if (/^sb_publishable_[A-Za-z0-9_-]{8,}$/.test(key)) return "publishable";
  if (/^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key)) return "legacy-jwt";
  return null;
}
/** A secret/service key must never be used as the public key (it would be shipped to every browser). */
export const looksSecret = (key: string) => key.startsWith("sb_secret_");

export function isAllowedSupabaseUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.username || u.password || u.search || u.hash) return false;
    if (u.protocol === "https:" && /\.supabase\.(co|in)$/.test(u.hostname)) return true;
    return u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1"); // local Supabase only
  } catch { return false; }
}

export function publicSupabaseConfig(): PublicSupabaseConfig | null {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
  if (!url || !key || !isAllowedSupabaseUrl(url) || looksSecret(key)) return null;
  const keyKind = classifyPublicKey(key);
  return keyKind ? { url, key, keyKind } : null;
}
