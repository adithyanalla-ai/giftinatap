import { brand } from "@/lib/brand";

/**
 * Central, configurable business settings. Nothing here is invented:
 * contact channels stay empty until the business sets them via env vars,
 * and the UI hides or labels anything that is not configured.
 */
/** Canonical origin: explicit env first, then the Vercel production host, then the deployment host; localhost only in dev. */
function resolveSiteUrl(): string {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (process.env.VERCEL_ENV === "production" && prod) return `https://${prod}`;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

export const siteConfig = {
  name: brand.brandName,
  tagline: brand.brandTagline,
  description:
    "Turn your favourite memories, heartfelt words and special moments into a magical personalised website made just for them.",
  url: resolveSiteUrl(),
  contact: {
    /** The owner-confirmed business mailbox. NEXT_PUBLIC_CONTACT_EMAIL overrides it (set it empty to hide the address). */
    email: process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "connect@tapforsurprise.com",
    phone: process.env.NEXT_PUBLIC_CONTACT_PHONE ?? "",
    instagram: process.env.NEXT_PUBLIC_INSTAGRAM_URL ?? "",
  },
  /** Publishing, payments and cloud save are off until backend services exist. */
  publishingEnabled: process.env.NEXT_PUBLIC_PUBLISHING_ENABLED === "true",
  /** Pricing is intentionally unset; the business decides its commercial model. */
  pricing: null as null | { label: string },
} as const;
