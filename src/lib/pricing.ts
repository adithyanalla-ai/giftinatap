/**
 * Central pricing configuration. Money is ALWAYS integer paise.
 * Prices come from lib/catalog/prices.ts (owner-approved launch pricing).
 * The server must recompute the amount from its own table; a client amount is never authoritative.
 */
import type { TemplateId } from "./templates/types";
import { TEMPLATE_PRICE_PAISE } from "./catalog/prices";
import { getPack, packSavingsPaise, packValuePaise } from "./catalog/packs";

export const CURRENCY = "INR" as const;

export interface PriceLine { label: string; paise: number }
export interface Quote {
  currency: typeof CURRENCY;
  /** null while the owner has not approved a price. */
  lines: PriceLine[] | null;
  subtotalPaise: number | null;
  discountPaise: number;
  totalPaise: number | null;
  configured: boolean;
}

/** Whole paise from a rupee decimal string, without floating point drift. */
export const rupeesToPaise = (r: string): number => {
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(r.trim());
  if (!m) throw new Error("Invalid rupee amount");
  return Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0") || 0);
};

export const formatInr = (paise: number): string => {
  const rupees = Math.floor(paise / 100), p = paise % 100;
  const s = String(rupees);
  // Indian digit grouping: last three digits, then pairs (12,34,567).
  const indian = s.length > 3 ? s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + s.slice(-3) : s;
  return `₹${indian}${p ? "." + String(p).padStart(2, "0") : ""}`;
};

/** Authoritative price for an individual gift, from the single catalog table (never from env or the client). */
export function displayPricePaise(id: TemplateId): number | null {
  return TEMPLATE_PRICE_PAISE[id] ?? null;
}

/**
 * Tax treatment is NOT decided yet. Prices are shown as listed; whether they include tax is a pending owner decision.
 * Configure NEXT_PUBLIC_TAX_NOTE with the approved wording once confirmed.
 */
export const taxNote = (): string => process.env.NEXT_PUBLIC_TAX_NOTE?.trim() || "Applicable tax treatment is pending owner confirmation.";

export interface Discount { code: string; kind: "percent" | "flat"; value: number }

/** Pure, testable calculation. Percent discounts round down; the total never goes below zero. */
export function quoteFor(id: TemplateId, discount?: Discount | null): Quote {
  const base = displayPricePaise(id);
  if (base === null) return { currency: CURRENCY, lines: null, subtotalPaise: null, discountPaise: 0, totalPaise: null, configured: false };
  return computeQuote(base, `Gift: ${id}`, discount);
}

export function computeQuote(basePaise: number, label: string, discount?: Discount | null): Quote {
  let d = 0;
  if (discount) d = discount.kind === "percent" ? Math.floor((basePaise * Math.min(100, Math.max(0, discount.value))) / 100) : Math.max(0, Math.floor(discount.value));
  d = Math.min(d, basePaise);
  return { currency: CURRENCY, lines: [{ label, paise: basePaise }], subtotalPaise: basePaise, discountPaise: d, totalPaise: basePaise - d, configured: true };
}

/** Product-aware quote used by checkout and (later) server-side Razorpay order creation. */
export type ProductRef = { type: "gift"; id: TemplateId } | { type: "pack"; id: string };
export interface ProductQuote extends Quote { productType: "gift" | "pack"; productId: string; productName?: string; valuePaise: number; savingsPaise: number; includedTemplateIds: TemplateId[] }

export function quoteForProduct(ref: ProductRef, discount?: Discount | null): ProductQuote | null {
  if (ref.type === "gift") {
    const base = displayPricePaise(ref.id);
    if (base === null) return null;
    return { ...computeQuote(base, `Gift: ${ref.id}`, discount), productType: "gift", productId: ref.id, valuePaise: base, savingsPaise: 0, includedTemplateIds: [ref.id] };
  }
  const pack = getPack(ref.id);
  if (!pack || pack.availability !== "available") return null;
  return { ...computeQuote(pack.pricePaise, `Gift pack: ${pack.name}`, discount), productType: "pack", productId: pack.id, productName: pack.name, valuePaise: packValuePaise(pack), savingsPaise: packSavingsPaise(pack), includedTemplateIds: [...pack.templateIds] };
}
