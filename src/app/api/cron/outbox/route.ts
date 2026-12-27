import { randomUUID } from "node:crypto";
import { adminSupabase } from "@/lib/supabase/admin";
import { heartbeat } from "@/lib/server/heartbeat";
import { json } from "@/lib/server/http";
import { deliverToFormspree } from "@/lib/submissions/formspree";
import { cronAuthorised, getOutboxStore, processOutbox } from "@/lib/submissions/outbox";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Scheduled worker (Vercel Cron). Protected by CRON_SECRET; reports "not configured" until the database adapter exists. */
export async function GET(req: Request) {
  if (!cronAuthorised(req.headers.get("authorization"), process.env.CRON_SECRET)) return json({ ok: false, code: "unauthorised" }, 401);
  const store = getOutboxStore();
  if (!store) return json({ ok: false, code: "not_configured", message: "The notification outbox needs the database integration." }, 503);
  const summary = await processOutbox(store, (p) => deliverToFormspree(p), `worker-${randomUUID().slice(0, 8)}`);
  const db = adminSupabase(); if (db) await heartbeat(db, "outbox", true, "formspree", { claimed: (summary as { claimed?: number }).claimed ?? null });
  return json({ ok: true, ...summary });
}
