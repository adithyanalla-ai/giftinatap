"use client";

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

const LS_PREFIX = "giat:draft:v1:";
const DB_NAME = "giftinatap";
const STORE = "photos";

export const PHOTO_RULES = {
  maxInputBytes: 12 * 1024 * 1024,
  types: ["image/jpeg", "image/png", "image/webp"],
  maxEdge: 1600,
  quality: 0.86,
} as const;

interface StoredDraft {
  content: GiftContent;
  updatedAt: number;
}

const stripSrc = (content: GiftContent): GiftContent => ({
  ...content,
  photos: content.photos.map(({ id, caption, fit, focus, noSample }) => ({ id, caption, ...(fit ? { fit } : {}), ...(focus ? { focus } : {}), ...(noSample ? { noSample } : {}) })),
});

export function loadDraft(templateId: TemplateId): StoredDraft | null {
  try {
    const raw = window.localStorage.getItem(LS_PREFIX + templateId);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredDraft;
    if (!parsed?.content) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveDraft(templateId: TemplateId, content: GiftContent): boolean {
  try {
    const payload: StoredDraft = { content: stripSrc(content), updatedAt: Date.now() };
    window.localStorage.setItem(LS_PREFIX + templateId, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export async function clearDraft(templateId: TemplateId): Promise<void> {
  try {
    window.localStorage.removeItem(LS_PREFIX + templateId);
  } catch {
    /* ignore */
  }
  await deleteAllPhotos(templateId);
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

export async function getPhotoBlob(templateId: TemplateId, slotId: string): Promise<Blob | null> {
  try {
    const v = await tx<Blob | undefined>("readonly", (s) => s.get(key(templateId, slotId)));
    return v ?? null;
  } catch {
    return null;
  }
}

export async function deletePhoto(templateId: TemplateId, slotId: string): Promise<void> {
  try {
    await tx("readwrite", (s) => s.delete(key(templateId, slotId)));
  } catch {
    /* ignore */
  }
}

async function deleteAllPhotos(templateId: TemplateId): Promise<void> {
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

export async function putPhoto(templateId: TemplateId, slotId: string, file: File): Promise<Blob> {
  const blob = await processImage(file);
  await tx("readwrite", (s) => s.put(blob, key(templateId, slotId)));
  return blob;
}

/**
 * Attach blob: URLs to each photo slot that has a stored image.
 * Call `revoke()` when the URLs are no longer needed.
 */
export async function hydratePhotos(
  templateId: TemplateId,
  content: GiftContent,
): Promise<{ content: GiftContent; revoke: () => void }> {
  const urls: string[] = [];
  const photos: PhotoSlot[] = await Promise.all(
    content.photos.map(async (p) => {
      const blob = await getPhotoBlob(templateId, p.id);
      const keep = { id: p.id, caption: p.caption, ...(p.fit ? { fit: p.fit } : {}), ...(p.focus ? { focus: p.focus } : {}), ...(p.noSample ? { noSample: true } : {}) };
      if (!blob) return keep;
      const url = URL.createObjectURL(blob);
      urls.push(url);
      return { ...keep, src: url };
    }),
  );
  return { content: { ...content, photos }, revoke: () => urls.forEach((u) => URL.revokeObjectURL(u)) };
}
