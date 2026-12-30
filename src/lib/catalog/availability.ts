import { publicCapabilities } from "@/lib/config";

/**
 * One honest sentence about what can be done today, derived from the real capability flags (never assumed).
 * Used by the homepage, product, pack and delivery pages so the wording changes automatically when payment or publishing is switched on.
 */
export function availabilityNote(): { title: string; body: string; live: boolean } {
  const c = publicCapabilities();
  if (c.payments && c.publishing) return { live: true, title: "Available now", body: "Pay securely online, publish your personalised gift and share its private link. You can preview and save drafts for free first." };
  if (c.publishing) return { live: false, title: "Publishing is open; online payment is not yet", body: "You can preview, personalise and save drafts for free. Online payment opens after payment-provider verification, so nothing can be bought yet and nothing is charged." };
  return { live: false, title: "Preview and prepare now; payment opens later", body: "You can browse, preview, personalise and save drafts for free. Online payment and publishing open after launch setup and payment-provider verification, so nothing can be bought or published yet and nothing is charged." };
}

export const DELIVERY_SUMMARY = "Delivered digitally as a private web link that you share yourself. Nothing is shipped and there is no physical product.";
