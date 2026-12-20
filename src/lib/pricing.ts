/**
 * Central pricing configuration. Money is ALWAYS integer paise.
 * No price has been approved by the business yet, so every price is `null` and checkout shows
 * "Price to be confirmed". Set NEXT_PUBLIC_PRICE_PAISE_<TEMPLATE_ID> (display only) later.
 * The server must recompute the amount from its own table; a client amount is never authoritative.
 */
import type { TemplateId } from "./templates/types";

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

/** Public display-only price table, filled from env when the owner approves prices. Never trusted by servers. */
export function displayPricePaise(id: TemplateId): number | null {
  const raw = process.env[`NEXT_PUBLIC_PRICE_PAISE_${id.toUpperCase().replace(/-/g, "_")}`];
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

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
