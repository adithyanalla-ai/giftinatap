import type { GiftContent, TemplateId } from "@/lib/templates/types";

/**
 * Backend-ready seam for publishing. The frontend only talks to this
 * interface, so Supabase (database, auth, object storage) and Razorpay
 * (payments) can be connected later without touching components.
 *
 * Until then every method reports that services are not configured. The UI
 * must show that honestly and never fake a save, payment or share link.
 */
export class NotConfiguredError extends Error {
  constructor(feature: string) {
    super(`${feature} is not enabled yet.`);
    this.name = "NotConfiguredError";
  }
}

export interface PublishResult {
  id: string;
  url: string;
}

export interface RsvpPayload {
  name: string;
  attending: "yes" | "no" | "maybe";
  guests: number;
  note?: string;
}

export interface PublishingService {
  isConfigured(): boolean;
  /** Persist a draft and its photos to cloud storage. */
  saveToCloud(templateId: TemplateId, content: GiftContent): Promise<void>;
  /** Create a payment order, then publish and return the shareable URL. */
  publish(templateId: TemplateId, content: GiftContent): Promise<PublishResult>;
  /** Store a guest response for a published invitation. */
  submitRsvp(giftId: string, payload: RsvpPayload): Promise<void>;
}

const notConfigured: PublishingService = {
  isConfigured: () => false,
  saveToCloud: () => Promise.reject(new NotConfiguredError("Cloud save")),
  publish: () => Promise.reject(new NotConfiguredError("Publishing")),
  submitRsvp: () => Promise.reject(new NotConfiguredError("RSVP collection")),
};

export const publishing: PublishingService = notConfigured;
