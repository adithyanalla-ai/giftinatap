import "server-only";
import type { ResolvedProduct, SubmissionInput } from "./model";
import { SUBMISSION_LABELS } from "./model";
import { brand } from "@/lib/brand";

/** Owner-supplied Formspree form. Override with FORMSPREE_ENDPOINT. The URL is a public form address, not a secret. */
export const DEFAULT_FORMSPREE_ENDPOINT = "https://formspree.io/f/xljnpgjg";
export const formspreeEndpoint = (): string => process.env.FORMSPREE_ENDPOINT?.trim() || DEFAULT_FORMSPREE_ENDPOINT;

export type DeliveryStatus = "accepted" | "invalid" | "rate_limited" | "provider_error" | "timeout" | "network";
export interface DeliveryResult { status: DeliveryStatus; httpStatus?: number }

/** Flat, minimal notification payload. Never includes photos, letters, recipient responses or secrets. */
export function buildPayload(submissionId: string, i: SubmissionInput, p: ResolvedProduct, receivedAt: string): Record<string, string> {
  const out: Record<string, string> = {
    _subject: `${brand.brandName} · ${SUBMISSION_LABELS[i.type]}${p.productName ? ` · ${p.productName}` : ""}`,
    submissionId, type: i.type, typeLabel: SUBMISSION_LABELS[i.type], name: i.name, email: i.email, receivedAt, sourcePage: i.sourcePage, privacyAcknowledged: "yes",
  };
  if (i.phone) out.phone = i.phone;
  if (i.message) out.message = i.message;
  if (p.productType !== "none") { out.productType = p.productType; out.productId = p.productId; out.productName = p.productName; if (p.priceLabel) out.configuredPrice = p.priceLabel; }
  return out;
}

/**
 * Single attempt, no automatic retry: a timeout is ambiguous (the provider may still have accepted it), so retrying could
 * create a duplicate. Success is reported only for an accepted provider response.
 */
export async function deliverToFormspree(payload: Record<string, string>, opts: { fetchImpl?: typeof fetch; endpoint?: string; timeoutMs?: number } = {}): Promise<DeliveryResult> {
  const f = opts.fetchImpl ?? fetch;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), opts.timeoutMs ?? 8000);
  try {
    const res = await f(opts.endpoint ?? formspreeEndpoint(), { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(payload), signal: ctl.signal, redirect: "error" });
    if (res.status === 200 || res.status === 201 || res.status === 202) {
      try { const j = (await res.json()) as { ok?: boolean; error?: string }; if (j && j.ok === false) return { status: "provider_error", httpStatus: res.status }; } catch { /* non-JSON 2xx still counts as accepted */ }
      return { status: "accepted", httpStatus: res.status };
    }
    if (res.status === 429) return { status: "rate_limited", httpStatus: 429 };
    if (res.status === 400 || res.status === 422) return { status: "invalid", httpStatus: res.status };
    return { status: "provider_error", httpStatus: res.status };
  } catch (err) {
    return { status: err instanceof Error && err.name === "AbortError" ? "timeout" : "network" };
  } finally { clearTimeout(timer); }
}
