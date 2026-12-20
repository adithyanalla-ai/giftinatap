"use client";

import { createContext, useContext } from "react";

/**
 * Where a photobooth photo may go.
 *  sample    temporary only: shown in this visit, never saved or uploaded, the shared sample is never modified
 *  draft     same as sample (a full-screen preview of a draft does not edit the draft)
 *  studio    the creator can explicitly "Save to My Gift" (stored on this device with the draft's other photos)
 *  recipient a local souvenir for the recipient; never changes the creator's gift and is never sent anywhere
 */
export type BoothMode = "sample" | "draft" | "studio" | "recipient";
export interface BoothApi {
  mode: BoothMode;
  /** Studio only. Resolves with the slot used, or rejects with a readable message. */
  saveToGift?: (photo: Blob, caption: string) => Promise<{ slot: number; replaced: boolean }>;
}
const Ctx = createContext<BoothApi>({ mode: "recipient" });
export const PhotoboothProvider = Ctx.Provider;
export const usePhotobooth = () => useContext(Ctx);
