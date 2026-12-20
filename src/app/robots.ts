import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/site-config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/create/", "/g/", "/gifts", "/account", "/admin", "/orders", "/demo", "/api/"] }],
    sitemap: `${siteConfig.url}/sitemap.xml`,
  };
}
