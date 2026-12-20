/**
 * Photo storage seam. Today only the on-device store is real (IndexedDB, see drafts.ts).
 * `cloud` is the contract for Supabase Storage: uploads go to the private `gift-media` bucket under
 * `<owner_id>/<gift_id>/<slot_id>.webp`, are size/mime checked again server side, and are only referenced by path.
 * The UI must label `origin` honestly: a "local" photo has NOT been uploaded anywhere.
 */
export type PhotoOrigin = "sample" | "local" | "cloud";

export interface PhotoStore {
  readonly origin: Exclude<PhotoOrigin, "sample">;
  available(): boolean;
  put(giftKey: string, slotId: string, blob: Blob): Promise<{ path: string }>;
  remove(giftKey: string, slotId: string): Promise<void>;
}

export const cloudPhotoStore: PhotoStore = {
  origin: "cloud",
  available: () => false,
  put: () => Promise.reject(new Error("Cloud photo storage is not enabled yet.")),
  remove: () => Promise.reject(new Error("Cloud photo storage is not enabled yet.")),
};

export const originLabel: Record<PhotoOrigin, string> = {
  sample: "Sample art, not published",
  local: "Your photo, stored on this device only",
  cloud: "Your photo, uploaded",
};
