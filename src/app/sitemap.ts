import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/site-config";
import { availablePacks } from "@/lib/catalog/packs";
import { TEMPLATES } from "@/lib/templates/registry";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: siteConfig.url, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${siteConfig.url}/create`, lastModified: now, changeFrequency: "weekly" as const, priority: 0.9 },
    { url: `${siteConfig.url}/packs`, lastModified: now, changeFrequency: "weekly" as const, priority: 0.9 },
    { url: `${siteConfig.url}/about`, lastModified: now, changeFrequency: "yearly" as const, priority: 0.4 },
    ...TEMPLATES.map((t) => ({ url: `${siteConfig.url}/products/${t.slug}`, lastModified: now, changeFrequency: "monthly" as const, priority: 0.8 })),
    ...TEMPLATES.map((t) => ({
      url: `${siteConfig.url}/preview/${t.slug}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    ...availablePacks().map((p) => ({ url: `${siteConfig.url}/packs/${p.slug}`, lastModified: now, changeFrequency: "monthly" as const, priority: 0.8 })),
    { url: `${siteConfig.url}/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.2 },
    { url: `${siteConfig.url}/terms`, lastModified: now, changeFrequency: "yearly", priority: 0.2 },
    ...["refunds", "contact", "report", "data-deletion", "digital-delivery", "support-policy", "media-privacy", "cookies"].map((p) => ({ url: `${siteConfig.url}/${p}`, lastModified: now, changeFrequency: "yearly" as const, priority: 0.2 })),
  ];
}
