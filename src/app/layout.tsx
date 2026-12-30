import { ConsentBanner } from "@/components/ConsentBanner";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { siteConfig } from "@/lib/site-config";
import { MotionGovernor } from "@/components/ui/MotionGovernor";
import { ProtectionGuard } from "@/components/protection/ProtectionGuard";
import { AccountProvider } from "@/components/account/AccountProvider";
import "./globals.css";
import { brand } from "@/lib/brand";

const fraunces = localFont({
  src: [
    { path: "../fonts/fraunces-normal.woff2", style: "normal", weight: "100 900" },
    { path: "../fonts/fraunces-italic.woff2", style: "italic", weight: "100 900" },
  ],
  variable: "--font-fraunces",
  display: "swap",
});

const poppins = localFont({
  src: [
    { path: "../fonts/poppins-400.woff2", weight: "400", style: "normal" },
    { path: "../fonts/poppins-500.woff2", weight: "500", style: "normal" },
    { path: "../fonts/poppins-600.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-poppins",
  display: "swap",
});

const caveat = localFont({
  src: [{ path: "../fonts/caveat-500.woff2", weight: "500", style: "normal" }],
  variable: "--font-caveat",
  display: "swap",
  preload: false,
});

const telugu = localFont({
  src: [
    { path: "../fonts/telugu-400.woff2", weight: "400", style: "normal" },
    { path: "../fonts/telugu-600.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-telugu",
  display: "swap",
  preload: false,
});

const devanagari = localFont({
  src: [
    { path: "../fonts/devanagari-400.woff2", weight: "400", style: "normal" },
    { path: "../fonts/devanagari-600.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-devanagari",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: `${siteConfig.name} — ${siteConfig.tagline}`,
    template: `%s · ${siteConfig.name}`,
  },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  openGraph: {
    type: "website",
    siteName: siteConfig.name,
    title: `${siteConfig.name} — ${siteConfig.tagline}`,
    description: siteConfig.description,
    url: "/",
    images: [{ url: "/og.jpg", width: 1200, height: 630, alt: `${brand.brandName} — a lavender gift box with a peach ribbon` }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${siteConfig.name} — ${siteConfig.tagline}`,
    description: siteConfig.description,
    images: ["/og.jpg"],
  },
  alternates: { canonical: "/" },
  icons: {
    icon: [
      { url: "/brand/icon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/brand/icon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/brand/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#fff8f0",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fraunces.variable} ${poppins.variable} ${caveat.variable} ${telugu.variable} ${devanagari.variable}`}>
      <body>
        <noscript>
          <style>{`.reveal{opacity:1!important;transform:none!important}`}</style>
        </noscript>
        <a
          href="#main"
          className="sr-only-focusable fixed left-3 top-3 z-[100] rounded-full bg-plum px-4 py-2 text-sm text-ivory"
        >
          Skip to content
        </a>
        <MotionGovernor /><ProtectionGuard /><AccountProvider>{children}</AccountProvider><ConsentBanner />
      </body>
    </html>
  );
}
