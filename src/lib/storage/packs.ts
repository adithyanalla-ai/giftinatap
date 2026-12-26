"use client";

import { getViewer, isClaimable, isMine } from "./owner";
import { getPack } from "@/lib/catalog/packs";
import { validateContent } from "@/lib/gifts/validate";
import { cloneSample, getTemplate } from "@/lib/templates/registry";
import type { GiftContent, TemplateId } from "@/lib/templates/types";
import { claimDraft, createDraft, deleteDraft, getDraft, listGuestDrafts, saveDraftContent } from "./drafts";

/**
 * LOCAL pack drafts: a workspace that associates exactly three gift slots with one Signature Gift Pack.
 * Each slot references an ordinary single-gift draft (created on demand) so names, photos, messages and dates stay independent.
 * A pack draft is NOT a purchase and carries no entitlement. Entitlements will be created by the server after verified payment.
 */
export interface PackSlot { slot: 0 | 1 | 2; templateId: TemplateId; draftId: string | null }
export interface PackDraft { owner?: string; id: string; packId: string; name: string; status: "draft" | "archived"; createdAt: number; updatedAt: number; slots: [PackSlot, PackSlot, PackSlot] }
export type SlotStatus = "not-started" | "in-progress" | "ready";

const KEY = "giat:packs:v1";
const ls = () => { try { return window.localStorage; } catch { return null; } };
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().slice(0, 12) : Date.now().toString(36) + Math.random().toString(36).slice(2, 8));

function readAll(): PackDraft[] {
  try {
    const v = JSON.parse(ls()?.getItem(KEY) ?? "[]") as PackDraft[];
    return Array.isArray(v) ? v.filter((p) => p && typeof p.id === "string" && getPack(p.packId) && Array.isArray(p.slots) && p.slots.length === 3) : [];
  } catch { return []; }
}
/** Only the current viewer's own pack workspaces (see owner.ts). Writes always go through the full list so nobody's data is lost. */
const read = (): PackDraft[] => readAll().filter((p) => isMine(p.owner));
function write(list: PackDraft[]): boolean { try { ls()?.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; } }

export const listPackDrafts = (): PackDraft[] => read().sort((a, b) => b.updatedAt - a.updatedAt);
/** Guest pack workspaces on this browser, offered to a signed-in customer ONLY for an explicit, confirmed claim. */
export const listGuestPackDrafts = (): PackDraft[] =>
  typeof getViewer() === "string" ? readAll().filter((p) => p.status === "draft" && isClaimable(p.owner)).sort((a, b) => b.updatedAt - a.updatedAt) : [];
/**
 * Moves ONE guest pack workspace and its guest gift drafts into the signed-in customer's ownership. Only called from an explicit
 * confirmation. Slot drafts that already belong to someone else are never touched, and nothing is deleted from this device.
 */
export function claimPackDraft(id: string): { claimed: boolean; gifts: number } {
  const v = getViewer(); if (typeof v !== "string") return { claimed: false, gifts: 0 };
  const pack = readAll().find((p) => p.id === id);
  if (!pack || !isClaimable(pack.owner)) return { claimed: false, gifts: 0 };
  const guestIds = new Set(listGuestDrafts().map((d) => d.id));
  let gifts = 0;
  for (const s of pack.slots) if (s.draftId && guestIds.has(s.draftId) && claimDraft(s.draftId)) gifts++;
  const ok = write(readAll().map((p) => (p.id === id && isClaimable(p.owner) ? { ...p, owner: v } : p)));
  return { claimed: ok, gifts };
}
export const getPackDraft = (id: string): PackDraft | null => read().find((p) => p.id === id) ?? null;
/** The newest active pack draft for a pack, so opening the same pack again resumes it rather than duplicating it. */
export const activePackDraftFor = (packId: string): PackDraft | null => listPackDrafts().find((p) => p.packId === packId && p.status === "draft") ?? null;

export function createPackDraft(packId: string, forceNew = false): PackDraft | null {
  const pack = getPack(packId); if (!pack) return null;
  if (!forceNew) { const ex = activePackDraftFor(pack.id); if (ex) return ex; }
  const now = Date.now();
  const v = getViewer();
  const d: PackDraft = { ...(typeof v === "string" ? { owner: v } : {}), id: newId(), packId: pack.id, name: pack.name, status: "draft", createdAt: now, updatedAt: now, slots: pack.templateIds.map((templateId, i) => ({ slot: i as 0 | 1 | 2, templateId, draftId: null })) as PackDraft["slots"] };
  return write([...readAll(), d]) ? d : null;
}

const patch = (id: string, fn: (p: PackDraft) => PackDraft) => write(readAll().map((p) => (p.id === id && isMine(p.owner) ? { ...fn(p), updatedAt: Date.now() } : p)));
export const renamePackDraft = (id: string, name: string) => !!name.trim() && patch(id, (p) => ({ ...p, name: name.trim().slice(0, 80) }));
export const setPackStatus = (id: string, status: PackDraft["status"]) => patch(id, (p) => ({ ...p, status }));
export const linkPackSlot = (packDraftId: string, slot: number, draftId: string) =>
  patch(packDraftId, (p) => ({ ...p, slots: p.slots.map((s) => (s.slot === slot ? { ...s, draftId } : s)) as PackDraft["slots"] }));

/** Deleting a pack draft also deletes its three gift drafts (the UI asks for confirmation first). */
export async function deletePackDraft(id: string): Promise<void> {
  const p = getPackDraft(id); if (!p) return;
  for (const s of p.slots) if (s.draftId) await deleteDraft(s.draftId);
  write(readAll().filter((x) => x.id !== id));
}

/** Customer-changed content: ready needs valid required fields AND both names changed from the demo sample. */
export function slotStatus(s: PackSlot): SlotStatus {
  if (!s.draftId) return "not-started";
  const d = getDraft(s.draftId); const meta = getTemplate(s.templateId);
  if (!d || !meta) return "not-started";
  const sample = meta.sample;
  const changed = (a: string, b: string) => a.trim() !== "" && a.trim().toLowerCase() !== b.trim().toLowerCase();
  const ok = Object.keys(validateContent(meta, d.content)).length === 0 && changed(d.content.recipientName, sample.recipientName) && changed(d.content.senderName, sample.senderName);
  return ok ? "ready" : "in-progress";
}
export const STATUS_LABEL: Record<SlotStatus, string> = { "not-started": "Not started", "in-progress": "In progress", ready: "Ready" };
export function packProgress(p: PackDraft): { ready: number; started: number; total: 3; percent: number } {
  const st = p.slots.map(slotStatus);
  const ready = st.filter((x) => x === "ready").length;
  return { ready, started: st.filter((x) => x !== "not-started").length, total: 3, percent: Math.round((ready / 3) * 100) };
}

/**
 * Explicit "apply recipient details to all gifts": copies ONLY recipient and sender names into the slots the user ticks.
 * Slots with an existing different name are reported back so the UI can confirm; nothing is silently overwritten.
 */
export function slotsWithDifferentNames(p: PackDraft, recipient: string, sender: string): number[] {
  return p.slots.flatMap((s) => {
    if (!s.draftId) return [];
    const d = getDraft(s.draftId); const sample = getTemplate(s.templateId)?.sample;
    if (!d || !sample) return [];
    const custom = (v: string, sv: string) => v.trim() !== "" && v.trim().toLowerCase() !== sv.trim().toLowerCase();
    return (custom(d.content.recipientName, sample.recipientName) && d.content.recipientName !== recipient) || (custom(d.content.senderName, sample.senderName) && d.content.senderName !== sender) ? [s.slot] : [];
  });
}
export function applyNamesToSlots(p: PackDraft, recipient: string, sender: string, overwrite: boolean): { applied: number; skipped: number } {
  let applied = 0, skipped = 0;
  const diff = new Set(slotsWithDifferentNames(p, recipient, sender));
  for (const s of p.slots) {
    const meta = getTemplate(s.templateId); if (!meta) continue;
    if (diff.has(s.slot) && !overwrite) { skipped++; continue; }
    let draftId = s.draftId; let content: GiftContent;
    if (draftId) { const d = getDraft(draftId); if (!d) continue; content = d.content; }
    else { content = cloneSample(meta); draftId = createDraft(s.templateId, content, `${meta.name} (${p.name})`); if (!draftId) continue; linkPackSlot(p.id, s.slot, draftId); }
    saveDraftContent(draftId, { ...content, recipientName: recipient, senderName: sender });
    applied++;
  }
  return { applied, skipped };
}
