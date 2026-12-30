"use client";

import { sanitizeGiftContent } from "@/lib/media/policy";
import { getViewer, isClaimable, isMine } from "./owner";
import type { GiftContent, PhotoSlot, TemplateId } from "@/lib/templates/types";

/**
 * Local-only draft persistence for the frontend-only version.
 *
 * - Text content lives in localStorage (small, JSON).
 * - Photos live in IndexedDB as processed Blobs. We never put base64 images
 *   in localStorage.
 *
 * Nothing here is cloud storage; the UI must never describe it as such.
 */

const DB_NAME = "giftinatap";
const STORE = "photos";

export const PHOTO_RULES = {
  maxInputBytes: 12 * 1024 * 1024,
  types: ["image/jpeg", "image/png", "image/webp"],
  maxEdge: 1600,
  quality: 0.86,
} as const;

const LEGACY_PREFIX = "giat:draft:v1:";
const INDEX_KEY = "giat:drafts:v2";
const BODY_PREFIX = "giat:draft:v2:";

export interface DraftMeta {
  id: string;
  templateId: TemplateId;
  name: string;
  status: "draft" | "archived";
  createdAt: number;
  updatedAt: number;
  /** Account id that owns this draft on this browser; absent for a guest draft. See owner.ts. */
  owner?: string;
}
export interface StoredDraft { content: GiftContent; updatedAt: number; meta: DraftMeta; /** A guest draft opened by a signed-in customer, who has not yet chosen to keep it in their account. */ claimable?: boolean }

/** Photos are stored by reference only (their bytes live in IndexedDB); sample art is never persisted. */
export const stripSrc = (content0: GiftContent): GiftContent => {
  const content = sanitizeGiftContent(content0);
  return {
  ...content,
  photos: content.photos.map(({ id, caption, fit, focus, noSample, assetId }) => ({ id, caption, ...(fit ? { fit } : {}), ...(focus ? { focus } : {}), ...(noSample ? { noSample } : {}), ...(assetId ? { assetId } : {}) })),
  ...(content.media?.length ? { media: content.media.map(({ id, assetId, kind, chapter, title, posterAssetId }) => ({ id, assetId, kind, chapter, title, ...(posterAssetId ? { posterAssetId } : {}) })) } : { media: undefined }),
  };
};

const ls = () => { try { return window.localStorage; } catch { return null; } };
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().slice(0, 12) : String(Date.now().toString(36) + Math.random().toString(36).slice(2, 8)));

function readIndex(): DraftMeta[] {
  const l = ls(); if (!l) return [];
  try {
    const raw = l.getItem(INDEX_KEY);
    const list = raw ? (JSON.parse(raw) as DraftMeta[]) : [];
    return Array.isArray(list) ? list.filter((m) => m && typeof m.id === "string") : [];
  } catch { return []; }
}
function writeIndex(list: DraftMeta[]): boolean {
  try { ls()?.setItem(INDEX_KEY, JSON.stringify(list)); return true; } catch { return false; }
}

/** One-time import of the old one-draft-per-template format. */
function migrateLegacy() {
  const l = ls(); if (!l) return;
  try {
    const legacy: string[] = [];
    for (let i = 0; i < l.length; i++) { const k = l.key(i); if (k?.startsWith(LEGACY_PREFIX)) legacy.push(k); }
    if (!legacy.length) return;
    const list = readIndex();
    for (const k of legacy) {
      const templateId = k.slice(LEGACY_PREFIX.length) as TemplateId;
      try {
        const old = JSON.parse(l.getItem(k) ?? "") as { content: GiftContent; updatedAt: number };
        if (old?.content) {
          const id = templateId; // keep the old photo key so existing photos still attach
          if (!list.some((m) => m.id === id)) {
            list.push({ id, templateId, name: `${old.content.recipientName || "My"} gift`, status: "draft", createdAt: old.updatedAt, updatedAt: old.updatedAt });
            l.setItem(BODY_PREFIX + id, JSON.stringify(stripSrc(old.content)));
          }
        }
      } catch { /* skip broken legacy entry */ }
      l.removeItem(k);
    }
    writeIndex(list);
  } catch { /* ignore */ }
}

/** Only the current viewer's own drafts (see owner.ts). */
export function listDrafts(): DraftMeta[] {
  migrateLegacy();
  return readIndex().filter((m) => isMine(m.owner)).sort((a, b) => b.updatedAt - a.updatedAt);
}
/** Guest drafts on this browser, offered to a signed-in customer ONLY for an explicit, confirmed import. */
export function listGuestDrafts(): DraftMeta[] {
  migrateLegacy();
  return typeof getViewer() === "string" ? readIndex().filter((m) => isClaimable(m.owner)).sort((a, b) => b.updatedAt - a.updatedAt) : [];
}
/** Moves one guest draft into the signed-in customer's ownership. Only called from an explicit confirmation. */
export function claimDraft(id: string): boolean {
  const v = getViewer(); if (typeof v !== "string") return false;
  let hit = false;
  const list = readIndex().map((m) => { if (m.id === id && isClaimable(m.owner)) { hit = true; return { ...m, owner: v }; } return m; });
  return hit && writeIndex(list);
}
export const latestDraftFor = (templateId: TemplateId): DraftMeta | null => listDrafts().find((m) => m.templateId === templateId && m.status === "draft") ?? null;

export function getDraft(id: string): StoredDraft | null {
  migrateLegacy();
  const meta = readIndex().find((m) => m.id === id);
  const l = ls();
  if (!meta || !l) return null;
  const mine = isMine(meta.owner), claimable = isClaimable(meta.owner);
  if (!mine && !claimable) return null;   // someone else's draft (or the viewer is not known yet): treated as not found
  try {
    const content = JSON.parse(l.getItem(BODY_PREFIX + id) ?? "") as GiftContent;
    return content ? { content: sanitizeGiftContent(content), updatedAt: meta.updatedAt, meta, ...(claimable ? { claimable: true } : {}) } : null;
  } catch { return null; }
}

/** Creates a draft record and returns its id. Fails (null) if the browser refuses storage. */
export function createDraft(templateId: TemplateId, content: GiftContent, name?: string): string | null {
  const id = newId();
  const now = Date.now();
  const v = getViewer();
  const meta: DraftMeta = { id, templateId, name: (name || `${content.recipientName || "Untitled"} gift`).slice(0, 80), status: "draft", createdAt: now, updatedAt: now, ...(typeof v === "string" ? { owner: v } : {}) };
  try {
    ls()?.setItem(BODY_PREFIX + id, JSON.stringify(stripSrc(content)));
  } catch { return null; }
  return writeIndex([...readIndex(), meta]) ? id : null;
}

export type SaveResult = "ok" | "quota" | "blocked";
/** May the current viewer change this draft? Their own, or a guest draft they have opened (it stays a guest draft until explicitly claimed). */
const writable = (id: string) => { const m = readIndex().find((x) => x.id === id); return !!m && (isMine(m.owner) || isClaimable(m.owner)); };
const ownedByViewer = (id: string) => { const m = readIndex().find((x) => x.id === id); return !!m && isMine(m.owner); };

export function saveDraftContent(id: string, content: GiftContent): SaveResult {
  const l = ls(); if (!l) return "blocked";
  if (!writable(id)) return "blocked";   // never write into someone else's draft
  try {
    l.setItem(BODY_PREFIX + id, JSON.stringify(stripSrc(content)));
    const list = readIndex().map((m) => (m.id === id ? { ...m, updatedAt: Date.now() } : m));
    return writeIndex(list) ? "ok" : "quota";
  } catch (e) {
    return e instanceof DOMException && (e.name === "QuotaExceededError" || e.code === 22) ? "quota" : "blocked";
  }
}

/** Replaces a local draft's text content in place (used when the user chooses the cloud version). */
export function createDraftFromCloud(templateId: TemplateId, content: GiftContent, name: string): string | null {
  return createDraft(templateId, content, name);
}

export function renameDraft(id: string, name: string): boolean {
  const n = name.trim().slice(0, 80); if (!n || !writable(id)) return false;
  return writeIndex(readIndex().map((m) => (m.id === id ? { ...m, name: n, updatedAt: Date.now() } : m)));
}
export function setDraftStatus(id: string, status: DraftMeta["status"]): boolean {
  if (!ownedByViewer(id)) return false;
  return writeIndex(readIndex().map((m) => (m.id === id ? { ...m, status, updatedAt: Date.now() } : m)));
}

export async function duplicateDraft(id: string): Promise<string | null> {
  const d = getDraft(id); if (!d) return null;
  const copy = createDraft(d.meta.templateId, d.content, `${d.meta.name} (copy)`);
  if (!copy) return null;
  for (const p of d.content.photos) {
    const blob = await getPhotoBlob(id, p.id);
    if (blob) { try { await tx("readwrite", (st) => st.put(blob, key(copy, p.id))); } catch { /* photo copy is best effort */ } }
  }
  return copy;
}

export async function deleteDraft(id: string): Promise<void> {
  if (!writable(id)) return;   // never delete someone else's draft
  try { ls()?.removeItem(BODY_PREFIX + id); } catch { /* ignore */ }
  writeIndex(readIndex().filter((m) => m.id !== id));
  await deleteAllPhotos(id);
}

/* ------------------------------ IndexedDB ------------------------------ */

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const key = (templateId: string, slotId: string) => `${templateId}:${slotId}`;

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = run(t.objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    t.oncomplete = () => db.close();
  });
}

export async function getPhotoBlob(key0: string, slotId: string): Promise<Blob | null> {
  try {
    const v = await tx<Blob | undefined>("readonly", (s) => s.get(key(key0, slotId)));
    return v ?? null;
  } catch {
    return null;
  }
}

export async function deletePhoto(key0: string, slotId: string): Promise<void> {
  try {
    await tx("readwrite", (s) => s.delete(key(key0, slotId)));
  } catch {
    /* ignore */
  }
}

export async function deleteAllPhotos(templateId: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const t = db.transaction(STORE, "readwrite");
      const store = t.objectStore(STORE);
      const range = IDBKeyRange.bound(`${templateId}:`, `${templateId}:\uffff`);
      store.delete(range);
      t.oncomplete = () => {
        db.close();
        resolve();
      };
      t.onerror = () => resolve();
    });
  } catch {
    /* ignore */
  }
}

/** Validate a user supplied image. Returns an error message or null. */
export function validatePhotoFile(file: File): string | null {
  if (!(PHOTO_RULES.types as readonly string[]).includes(file.type)) {
    return "Please choose a JPG, PNG or WebP image.";
  }
  if (file.size > PHOTO_RULES.maxInputBytes) {
    return "That image is larger than 12 MB. Please choose a smaller one.";
  }
  return null;
}

/** Downscale and re-encode so IndexedDB stays small and previews stay fast. */
async function processImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, PHOTO_RULES.maxEdge / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", PHOTO_RULES.quality),
  );
  if (!blob) throw new Error("Could not process image");
  return blob;
}

export async function putPhoto(key0: string, slotId: string, file: File): Promise<Blob> {
  const blob = await processImage(file);
  await tx("readwrite", (s) => s.put(blob, key(key0, slotId)));
  return blob;
}

/** Stores an already-processed image blob (used when restoring a cloud gift onto this device). */
export async function putPhotoBlob(key0: string, slotId: string, blob: Blob): Promise<void> {
  await tx("readwrite", (s) => s.put(blob, key(key0, slotId)));
}

/**
 * Attach blob: URLs to each photo slot that has a stored image.
 * Call `revoke()` when the URLs are no longer needed.
 */
export async function hydratePhotos(
  templateId: string,
  content: GiftContent,
): Promise<{ content: GiftContent; revoke: () => void }> {
  const urls: string[] = [];
  const photos: PhotoSlot[] = await Promise.all(
    content.photos.map(async (p) => {
      const blob = await getPhotoBlob(templateId, p.id);
      const keep = { id: p.id, caption: p.caption, ...(p.fit ? { fit: p.fit } : {}), ...(p.focus ? { focus: p.focus } : {}), ...(p.zoom && p.zoom > 1 ? { zoom: p.zoom } : {}), ...(p.noSample ? { noSample: true } : {}) };
      if (!blob) return keep;
      const url = URL.createObjectURL(blob);
      urls.push(url);
      return { ...keep, src: url };
    }),
  );
  return { content: { ...content, photos }, revoke: () => urls.forEach((u) => URL.revokeObjectURL(u)) };
}
