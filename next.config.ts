import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  images: {
    formats: ["image/avif", "image/webp"],
    deviceSizes: [360, 480, 640, 768, 1024, 1280, 1600, 1920],
    imageSizes: [64, 128, 256, 384],
    qualities: [75, 80, 85],
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },
  poweredByHeader: false,
  // Private originals for the watermarked preview route live outside /public and must be bundled with that serverless function.
  outputFileTracingIncludes: { "/api/preview-image/[name]": ["./protected-assets/thumbnails/**"] },
};

export default config;
