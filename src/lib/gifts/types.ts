import type { GiftContent, TemplateId } from "../templates/types";

export type GiftStatus = "draft" | "published" | "unpublished" | "archived";
export type PaymentStatus = "none" | "pending" | "paid" | "failed" | "refunded";

/** A gift owned by an account. Cloud records only exist once Supabase is live. */
export interface GiftRecord {
  id: string;            // uuid
  ownerId: string;       // auth.users id
  templateId: TemplateId;
  name: string;
  slug: string | null;   // unguessable public slug, set at publish time
  status: GiftStatus;
  content: GiftContent;  // photos hold storage paths, never sample art
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

export interface OrderRecord {
  id: string;
  giftId: string;
  ownerId: string;
  amountPaise: number;
  currency: "INR";
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  paymentStatus: PaymentStatus;
  createdAt: string;
}

export interface ResponseRecord {
  id: string;
  giftId: string;
  kind: "rsvp" | "reaction" | "proposal";
  payload: Record<string, unknown>;
  createdAt: string;
}

/** Why a public recipient lookup produced no gift. */
export type RecipientUnavailable = "invalid" | "not_found" | "unpublished" | "deleted" | "expired" | "unconfigured" | "network";

export type RecipientResult =
  | { ok: true; gift: { templateId: TemplateId; content: GiftContent } }
  | { ok: false; reason: RecipientUnavailable };
