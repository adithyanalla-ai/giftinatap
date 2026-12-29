import "server-only";
import { adminSupabase } from "@/lib/supabase/admin";
import { gateway, paymentConfig, REASON_TEXT, type Gateway, type PaymentConfig } from "@/lib/server/razorpay";
import { json } from "@/lib/server/http";
import type { Deps } from "@/lib/server/commerce";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Shared setup for payment routes: configuration guard + database + gateway, or a ready-made refusal response. */
export function payDeps(requireEnabled = true): { ok: true; deps: Deps; admin: SupabaseClient } | { ok: false; res: Response } {
  const cfg: PaymentConfig = paymentConfig(process.env, requireEnabled);
  if (!cfg.ok) return { ok: false, res: json({ ok: false, code: "payments_unavailable", message: REASON_TEXT[cfg.reason] }, 503) };
  const admin = adminSupabase();
  if (!admin) return { ok: false, res: json({ ok: false, code: "payments_unavailable", message: "Online payment is not available right now. Nothing was charged." }, 503) };
  const gw: Gateway = gateway(cfg);
  return { ok: true, deps: { admin, gw, cfg }, admin };
}
