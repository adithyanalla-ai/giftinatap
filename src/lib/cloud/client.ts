"use client";
import { publicCapabilities } from "@/lib/config";
import { browserSupabase } from "@/lib/supabase/browser";
import { publicSupabaseConfig } from "@/lib/supabase/config";
import { xhrUploader } from "./media";
import type { SyncDeps } from "./sync";

/** Cloud dependencies for the studio and dashboard, or null when cloud saving is not configured and switched on. */
export function cloudDeps(opts: { storage?: boolean } = {}): SyncDeps | null {
  const caps = publicCapabilities();
  if (!caps.auth || !caps.database || (opts.storage !== false && !caps.storage)) return null;
  const cfg = publicSupabaseConfig(); const db = browserSupabase();
  return cfg && db ? { db, upload: xhrUploader(db, cfg.url, cfg.key) } : null;
}

/** My Media needs auth + database + storage and its own switch (migration 0007). Returns what the library client needs, or null. */
export function libraryDeps(): { db: import("@supabase/supabase-js").SupabaseClient; baseUrl: string; key: string } | null {
  if (!publicCapabilities().mediaLibrary) return null;
  const cfg = publicSupabaseConfig(); const db = browserSupabase();
  return cfg && db ? { db, baseUrl: cfg.url, key: cfg.key } : null;
}
