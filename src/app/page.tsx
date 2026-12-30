import { TrackOnce } from "@/components/TrackOnce";
import { Nav } from "@/components/home/Nav";
import { HomeWelcome } from "@/components/home/HomeWelcome";
import { Hero } from "@/components/home/Hero";
import { ProductsServices } from "@/components/home/ProductsServices";
import { Boutique } from "@/components/home/Boutique";
import { Packs } from "@/components/home/Packs";
import { BirthdayWorld } from "@/components/home/BirthdayWorld";
import { WeddingWorld } from "@/components/home/WeddingWorld";
import { RomanticUniverse } from "@/components/home/RomanticUniverse";
import { MemoryWorld } from "@/components/home/MemoryWorld";
import { HowItWorks } from "@/components/home/HowItWorks";
import { Faq } from "@/components/home/Faq";
import { FinalSurprise } from "@/components/home/FinalSurprise";
import { Footer } from "@/components/home/Footer";
import { siteConfig } from "@/lib/site-config";

export default function HomePage() {
  return (
    <>
      <TrackOnce event="home_view" />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "WebSite", name: siteConfig.name, url: siteConfig.url, description: siteConfig.description, image: `${siteConfig.url}/og.jpg` }).replace(/</g, "\\u003c") }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "Brand", name: siteConfig.name, slogan: siteConfig.tagline, url: siteConfig.url, logo: `${siteConfig.url}/brand/logo-stacked.png` }).replace(/</g, "\\u003c") }}
      />
      <Nav />
      <main id="main">
        <Hero />
        <HomeWelcome />
        <ProductsServices />
        <Boutique />
        <Packs />
        <BirthdayWorld />
        <WeddingWorld />
        <RomanticUniverse />
        <MemoryWorld />
        <HowItWorks />
        <Faq />
        <FinalSurprise />
      </main>
      <Footer />
    </>
  );
}
