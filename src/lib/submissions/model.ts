/**
 * Shared, framework-free enquiry model + validation (used by the browser form and the server route).
 * Gift content (photos, letters, recipient responses) is NEVER part of a submission.
 */
import { getPack } from "@/lib/catalog/packs";
import { displayPricePaise, formatInr } from "@/lib/pricing";
import { getTemplate } from "@/lib/templates/registry";

export const SUBMISSION_TYPES = ["contact", "support", "custom-gift", "wedding-enquiry", "pack-enquiry", "publish-interest", "content-report"] as const;
export type SubmissionType = (typeof SUBMISSION_TYPES)[number];

export const SUBMISSION_LABELS: Record<SubmissionType, string> = {
  contact: "General enquiry", support: "Support request", "custom-gift": "Custom gift enquiry", "wedding-enquiry": "Wedding invitation enquiry",
  "pack-enquiry": "Gift pack enquiry", "publish-interest": "Publishing availability notification", "content-report": "Content report",
};

export const LIMITS = { name: 80, email: 120, phone: 20, message: 1500, source: 200, requestKey: 64 } as const;

export interface SubmissionInput {
  type: SubmissionType;
  name: string;
  email: string;
  phone?: string;
  templateId?: string;
  packId?: string;
  message?: string;
  sourcePage: string;
  privacyAck: boolean;
  /** Client-generated key so a double click or retry of the SAME form cannot deliver twice. */
  requestKey: string;
  /** Honeypot: real people never fill this. */
  website?: string;
}
export type FieldErrors = Partial<Record<"name" | "email" | "phone" | "message" | "privacyAck" | "templateId" | "packId" | "type" | "sourcePage" | "requestKey", string>>;

const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,}$/;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max + 1) : "");
const MESSAGE_REQUIRED: Record<SubmissionType, boolean> = { contact: true, support: true, "custom-gift": true, "wedding-enquiry": true, "pack-enquiry": true, "publish-interest": false, "content-report": true };

export function validateSubmission(raw: unknown): { ok: true; value: SubmissionInput } | { ok: false; errors: FieldErrors } {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const e: FieldErrors = {};
  const type = r.type as SubmissionType;
  if (!SUBMISSION_TYPES.includes(type)) e.type = "Unknown enquiry type.";
  const name = str(r.name, LIMITS.name), email = str(r.email, LIMITS.email), phone = str(r.phone, LIMITS.phone), message = str(r.message, LIMITS.message);
  const source = str(r.sourcePage, LIMITS.source), key = str(r.requestKey, LIMITS.requestKey);
  if (!name) e.name = "Please enter your name."; else if (name.length > LIMITS.name) e.name = `Keep your name under ${LIMITS.name} characters.`;
  if (!email) e.email = "Please enter your email."; else if (email.length > LIMITS.email || !EMAIL.test(email)) e.email = "That email address doesn't look right.";
  if (phone && !/^[+()\-\d\s]{7,20}$/.test(phone)) e.phone = "Use digits, spaces, + or - only.";
  if (SUBMISSION_TYPES.includes(type) && MESSAGE_REQUIRED[type] && !message) e.message = "Please tell us a little about your request.";
  if (message.length > LIMITS.message) e.message = `Keep this under ${LIMITS.message} characters.`;
  if (r.privacyAck !== true) e.privacyAck = "Please confirm you have read how we handle enquiries.";
  const templateId = str(r.templateId, 60), packId = str(r.packId, 60);
  if (templateId && !getTemplate(templateId)) e.templateId = "Unknown gift.";
  if (packId && !getPack(packId)) e.packId = "Unknown gift pack.";
  if (type === "pack-enquiry" && !packId) e.packId = "Choose a gift pack.";
  if (!source.startsWith("/") || source.startsWith("//") || source.length > LIMITS.source) e.sourcePage = "Invalid source page.";
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(key)) e.requestKey = "Missing request key.";
  if (Object.keys(e).length) return { ok: false, errors: e };
  return { ok: true, value: { type, name, email, phone: phone || undefined, templateId: templateId ? getTemplate(templateId)!.id : undefined, packId: packId ? getPack(packId)!.id : undefined, message: message || undefined, sourcePage: source, privacyAck: true, requestKey: key, website: str(r.website, 50) } };
}

export interface ResolvedProduct { productType: "gift" | "pack" | "none"; productId: string; productName: string; pricePaise: number | null; priceLabel: string }
/** Product name and price are always resolved on the server from the authoritative catalog, never taken from the client. */
export function resolveProduct(i: Pick<SubmissionInput, "templateId" | "packId">): ResolvedProduct {
  if (i.packId) { const p = getPack(i.packId)!; return { productType: "pack", productId: p.id, productName: p.name, pricePaise: p.pricePaise, priceLabel: formatInr(p.pricePaise) }; }
  if (i.templateId) { const t = getTemplate(i.templateId)!; const c = displayPricePaise(t.id); return { productType: "gift", productId: t.id, productName: t.name, pricePaise: c, priceLabel: c === null ? "" : formatInr(c) }; }
  return { productType: "none", productId: "", productName: "", pricePaise: null, priceLabel: "" };
}
