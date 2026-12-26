import type { MetadataRoute } from "next";
import { brand } from "@/lib/brand";
import { siteConfig } from "@/lib/site-config";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: brand.brandName,
    short_name: brand.shortBrandName,
    description: siteConfig.description,
    start_url: "/",
    display: "browser",
    background_color: "#FFF8F0",
    theme_color: "#6B3657",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
