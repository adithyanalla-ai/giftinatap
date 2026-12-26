"use client";
import { useEffect, useState } from "react";
import { useAccount } from "./AccountProvider";
import { cloudDeps, libraryDeps } from "@/lib/cloud/client";
import { listCloudGifts, type CloudGift } from "@/lib/cloud/gifts";
import { getUsage, type MediaUsage } from "@/lib/cloud/library";
import { listCloudPacks, type CloudPack } from "@/lib/cloud/packs";
import { localIdForGift } from "@/lib/cloud/sync";
import { listDrafts, type DraftMeta } from "@/lib/storage/drafts";
import { listPackDrafts, type PackDraft } from "@/lib/storage/packs";
import { getTemplate, TEMPLATES } from "@/lib/templates/registry";
import type { TemplateMeta } from "@/lib/templates/types";

export interface OrderLite { id: string; amount_paise: number; currency: string; payment_status: string; created_at: string }
export interface Activity { at: number; text: string; href: string }
export interface Dashboard {
  status: "loading" | "ready" | "partial";
  /** Most recent draft that can be opened right now (this device, or an account gift that also exists here). */
  latest: { name: string; templateName: string; href: string; at: number } | null;
  drafts: number; published: number; packs: number; localOnly: number;
  recentDrafts: { id: string; name: string; templateName: string; href: string; at: number }[];
  usage: MediaUsage | null;
  orders: { total: number; paid: number; waived: number; pending: number } | null;
  activity: Activity[];
  recommended: TemplateMeta[];
  hasAnything: boolean;
}
const EMPTY: Dashboard = { status: "loading", latest: null, drafts: 0, published: 0, packs: 0, localOnly: 0, recentDrafts: [], usage: null, orders: null, activity: [], recommended: [], hasAnything: false };

/** Real values only: the customer's own drafts on this device (owner-scoped) and their own account rows read through their own session. A source that is off or fails simply contributes nothing. */
export function useDashboardData(opts: { orders?: boolean } = {}): Dashboard {
  const { status, userId } = useAccount();
  const [d, setD] = useState<Dashboard>(EMPTY);
  useEffect(() => {
    if (status === "loading") return;
    let live = true;
    const local: DraftMeta[] = listDrafts().filter((m) => m.status === "draft");
    const lpacks: PackDraft[] = listPackDrafts().filter((p) => p.status === "draft");
    (async () => {
      let gifts: CloudGift[] = []; let cpacks: CloudPack[] = []; let usage: MediaUsage | null = null; let orders: Dashboard["orders"] = null; let partial = false;
      const deps = status === "signed-in" ? cloudDeps({ storage: false }) : null;
      if (deps) {
        const lib = libraryDeps();
        const [g, p, u, o] = await Promise.allSettled([
          listCloudGifts(deps.db), listCloudPacks(deps.db), lib ? getUsage(lib.db) : Promise.resolve(null),
          opts.orders ? deps.db.from("orders").select("id, amount_paise, currency, payment_status, created_at").eq("owner_id", userId ?? "").order("created_at", { ascending: false }).limit(100) : Promise.resolve(null),
        ]);
        if (g.status === "fulfilled") gifts = g.value; else partial = true;
        if (p.status === "fulfilled") cpacks = p.value; else partial = true;
        if (u.status === "fulfilled") usage = u.value;
        if (o.status === "fulfilled" && o.value && !("error" in o.value && o.value.error)) {
          const rows = ((o.value as { data: OrderLite[] | null }).data ?? []) as OrderLite[];
          orders = { total: rows.length, paid: rows.filter((r) => r.payment_status === "paid").length, waived: rows.filter((r) => r.payment_status === "waived").length, pending: rows.filter((r) => r.payment_status === "pending").length };
        } else if (opts.orders) partial = true;
      }
      const cloudDrafts = gifts.filter((g) => g.status === "draft");
      const cands = [
        ...local.map((m) => ({ id: m.id, name: m.name, tpl: getTemplate(m.templateId)?.name ?? "Gift", href: `/create/${m.templateId}?d=${m.id}`, at: m.updatedAt })),
        ...cloudDrafts.filter((g) => !localIdForGift(g.id)).map((g) => ({ id: g.id, name: g.name, tpl: getTemplate(g.templateId)?.name ?? "Gift", href: "/gifts?tab=drafts", at: Date.parse(g.updatedAt) })),
      ].sort((a, b) => b.at - a.at);
      const used = new Set<string>([...local.map((m) => m.templateId as string), ...gifts.map((g) => g.templateId as string)]);
      const occ = new Set(TEMPLATES.filter((t) => used.has(t.id)).flatMap((t) => t.occasions));
      const pool = [...TEMPLATES.filter((t) => !used.has(t.id) && t.occasions.some((o) => occ.has(o))), ...TEMPLATES.filter((t) => !used.has(t.id))];
      const recommended = [...new Map(pool.map((t) => [t.id, t])).values()].slice(0, 3);
      const activity: Activity[] = [
        ...gifts.filter((g) => g.publishedAt && g.status === "published").map((g) => ({ at: Date.parse(g.publishedAt!), text: `Published “${g.name}”`, href: "/gifts?tab=published" })),
        ...cands.slice(0, 6).map((c) => ({ at: c.at, text: `Edited “${c.name}”`, href: c.href })),
        ...cpacks.map((p) => ({ at: Date.parse(p.updatedAt), text: `Updated gift pack “${p.name}”`, href: "/gifts?tab=packs" })),
      ].sort((a, b) => b.at - a.at).slice(0, 5);
      const packs = new Set([...lpacks.map((p) => p.id), ...cpacks.map((p) => `c${p.id}`)]).size;
      if (!live) return;
      setD({
        status: partial ? "partial" : "ready",
        latest: cands[0] ? { name: cands[0].name, templateName: cands[0].tpl, href: cands[0].href, at: cands[0].at } : null,
        drafts: new Set([...local.map((m) => m.id), ...cloudDrafts.map((g) => `c${g.id}`)]).size,
        published: gifts.filter((g) => g.status === "published").length, packs, localOnly: local.length,
        recentDrafts: cands.slice(0, 3).map((c) => ({ id: c.id, name: c.name, templateName: c.tpl, href: c.href, at: c.at })),
        usage, orders, activity, recommended,
        hasAnything: cands.length > 0 || gifts.length > 0 || packs > 0,
      });
    })();
    return () => { live = false; };
  }, [status, userId, opts.orders]);
  return d;
}
