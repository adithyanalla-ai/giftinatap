import type { GiftContent, TemplateId } from "../templates/types";
import type { GiftRecord, OrderRecord, RecipientResult, ResponseRecord } from "./types";

/**
 * Data access seam. The UI depends only on this interface.
 * - `unconfiguredRepository`: production default until Supabase is connected. Reads return "unconfigured".
 * - `fixtureRepository`: isolated, clearly labelled demo data used by tests and the opt-in demo mode.
 * - A Supabase implementation goes in `src/lib/server/supabase-repository.ts` (server side, RLS-backed).
 */
export interface GiftRepository {
  readonly kind: "unconfigured" | "fixture" | "supabase";
  listGifts(ownerId: string): Promise<GiftRecord[]>;
  listOrders(ownerId: string): Promise<OrderRecord[]>;
  listResponses(giftId: string): Promise<ResponseRecord[]>;
  getRecipientGift(slug: string): Promise<RecipientResult>;
}

export class UnconfiguredError extends Error {
  constructor(what = "This feature") { super(`${what} is not enabled yet.`); this.name = "UnconfiguredError"; }
}

export const SLUG_RE = /^[A-Za-z0-9_-]{8,64}$/;

export const unconfiguredRepository: GiftRepository = {
  kind: "unconfigured",
  listGifts: () => Promise.reject(new UnconfiguredError("Saved gifts")),
  listOrders: () => Promise.reject(new UnconfiguredError("Orders")),
  listResponses: () => Promise.reject(new UnconfiguredError("Responses")),
  getRecipientGift: async (slug) => ({ ok: false, reason: SLUG_RE.test(slug) ? "unconfigured" : "invalid" }),
};

/* ------------------------- fixtures (never production) ------------------------- */

const fx = (over: Partial<GiftContent>): GiftContent => ({ recipientName: "", senderName: "", occasion: "", eventDate: "", eventTime: "", location: "", message: "", accent: "plum", musicUrl: "", extras: {}, photos: [], ...over });
export const FIXTURE_SLUGS = {
  published: "fixturepub0001",
  unpublished: "fixtureoff0001",
  deleted: "fixturedel0001",
  expired: "fixtureexp0001",
} as const;

const FIXTURE_GIFTS: Record<string, { status: "published" | "unpublished" | "deleted" | "expired"; templateId: TemplateId; content: GiftContent }> = {
  [FIXTURE_SLUGS.published]: { status: "published", templateId: "will-you-be-mine", content: fx({ recipientName: "Fixture Recipient", senderName: "Fixture Sender", message: "This is test fixture content, not a real gift.", extras: { question: "Will you test this?" } }) },
  [FIXTURE_SLUGS.unpublished]: { status: "unpublished", templateId: "partners-in-crime", content: fx({ recipientName: "Hidden" }) },
  [FIXTURE_SLUGS.deleted]: { status: "deleted", templateId: "partners-in-crime", content: fx({}) },
  [FIXTURE_SLUGS.expired]: { status: "expired", templateId: "partners-in-crime", content: fx({}) },
};

export const fixtureRepository: GiftRepository = {
  kind: "fixture",
  listGifts: async () => [],
  listOrders: async () => [],
  listResponses: async () => [],
  getRecipientGift: async (slug) => {
    if (!SLUG_RE.test(slug)) return { ok: false, reason: "invalid" };
    const g = FIXTURE_GIFTS[slug];
    if (!g) return { ok: false, reason: "not_found" };
    if (g.status === "published") return { ok: true, gift: { templateId: g.templateId, content: g.content } };
    return { ok: false, reason: g.status === "unpublished" ? "unpublished" : g.status === "deleted" ? "deleted" : "expired" };
  },
};

/** Fixture lookups are allowed only outside production, or when the owner explicitly sets DEMO_FIXTURES=true. */
export const fixturesAllowed = () => process.env.NODE_ENV !== "production" || process.env.DEMO_FIXTURES === "true";

/** Used by tests and server code that only wants the fixture/unconfigured choice. Real data is selected in `src/lib/server/repository.ts`. */
export function serverRepository(): GiftRepository {
  return fixturesAllowed() ? fixtureRepository : unconfiguredRepository;
}
