"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getPack } from "@/lib/catalog/packs";
import { createPackDraft, getPackDraft, linkPackSlot, renamePackDraft, type PackDraft } from "@/lib/storage/packs";
import { CloudError, mapError } from "./errors";
import { currentUserId } from "./gifts";
import { removeObjects } from "./media";
import { getLink, pullCloudGift, pushLocalDraft, type SyncDeps } from "./sync";

/**
 * Pack workspaces in the cloud: one `pack_workspaces` row plus up to three `pack_workspace_gifts` links, each pointing at an ordinary,
 * independently editable gift. A workspace is NOT a purchase and carries no entitlement; the database trigger guarantees every linked gift
 * belongs to the same customer and uses the template the pack defines for that slot. Prices come from the catalogue, never from here.
 */
const KEY = "giat:packlink:v1";
const ls = () => { try { return window.localStorage; } catch { return null; } };
const links = (): Record<string, string> => { try { const v = JSON.parse(ls()?.getItem(KEY) ?? "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; } };
const setLink = (localId: string, wsId: string) => { try { ls()?.setItem(KEY, JSON.stringify({ ...links(), [localId]: wsId })); } catch { /* ignore */ } };
export const packWorkspaceFor = (localId: string): string | null => links()[localId] ?? null;
const localFor = (wsId: string): string | null => Object.entries(links()).find(([, w]) => w === wsId)?.[0] ?? null;

export interface CloudPack { id: string; packId: string; name: string; updatedAt: string; slots: { slot: number; giftId: string; name: string; status: string; hasContent: boolean }[] }

export async function listCloudPacks(db: SupabaseClient): Promise<CloudPack[]> {
  const owner = await currentUserId(db);
  const { data, error } = await db.from("pack_workspaces").select("id, pack_id, name, updated_at, pack_workspace_gifts(slot, gift_id, gifts(name, status, content))").eq("owner_id", owner).order("updated_at", { ascending: false });
  if (error) throw mapError(error);
  type Row = { id: string; pack_id: string; name: string; updated_at: string; pack_workspace_gifts: { slot: number; gift_id: string; gifts: { name: string; status: string; content: { recipientName?: string } } | null }[] };
  return (data as unknown as Row[]).map((w) => ({ id: w.id, packId: w.pack_id, name: w.name, updatedAt: w.updated_at, slots: w.pack_workspace_gifts.sort((a, b) => a.slot - b.slot).map((s) => ({ slot: s.slot, giftId: s.gift_id, name: s.gifts?.name ?? "Gift", status: s.gifts?.status ?? "draft", hasContent: !!s.gifts?.content?.recipientName })) }));
}

export async function pushPackDraft(d: SyncDeps, localId: string): Promise<{ workspaceId: string; gifts: number; conflicts: number }> {
  const p = getPackDraft(localId);
  if (!p) throw new CloudError("notfound");
  if (!getPack(p.packId)) throw new CloudError("invalid");
  const owner = await currentUserId(d.db);
  let ws = packWorkspaceFor(localId);
  if (!ws) {
    const { data, error } = await d.db.from("pack_workspaces").insert({ owner_id: owner, pack_id: p.packId, name: p.name }).select("id").single();
    if (error) throw mapError(error);
    ws = (data as { id: string }).id; setLink(localId, ws);
  } else {
    const { error } = await d.db.from("pack_workspaces").update({ name: p.name }).eq("id", ws);
    if (error) throw mapError(error);
  }
  let gifts = 0, conflicts = 0;
  for (const s of p.slots) {
    if (!s.draftId) continue;
    const r = await pushLocalDraft(d, s.draftId);
    if (!r.ok && r.reason === "conflict") { conflicts++; continue; }
    const link = getLink(s.draftId); if (!link) continue;
    const { error } = await d.db.from("pack_workspace_gifts").upsert({ workspace_id: ws, slot: s.slot + 1, gift_id: link.giftId }, { onConflict: "workspace_id,slot" });
    if (error) throw mapError(error);
    gifts++;
  }
  return { workspaceId: ws, gifts, conflicts };
}

/** Restores a cloud workspace on this device as a normal local pack draft with its gift drafts (photos included). */
export async function pullCloudPack(db: SupabaseClient, wsId: string): Promise<PackDraft> {
  const all = await listCloudPacks(db);
  const ws = all.find((w) => w.id === wsId); if (!ws) throw new CloudError("notfound");
  let local = localFor(wsId) ? getPackDraft(localFor(wsId)!) : null;
  if (!local) { local = createPackDraft(ws.packId, true); if (!local) throw new CloudError("unknown", "Your browser blocked saving on this device."); setLink(local.id, wsId); renamePackDraft(local.id, ws.name); }
  for (const s of ws.slots) {
    const draftId = await pullCloudGift(db, s.giftId);
    linkPackSlot(local.id, s.slot - 1, draftId);
  }
  return getPackDraft(local.id)!;
}

export async function deleteCloudPack(db: SupabaseClient, wsId: string): Promise<void> {
  const ws = (await listCloudPacks(db)).find((w) => w.id === wsId); if (!ws) return;
  for (const s of ws.slots) {
    const m = await db.from("gift_media").select("storage_path").eq("gift_id", s.giftId);
    const paths = (m.data ?? []).map((x: { storage_path: string }) => x.storage_path);
    const { error } = await db.from("gifts").delete().eq("id", s.giftId);
    if (error) throw mapError(error);
    if (paths.length) await removeObjects(db)(paths).catch(() => {});
  }
  const { error } = await db.from("pack_workspaces").delete().eq("id", wsId);
  if (error) throw mapError(error);
}
