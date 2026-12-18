import { Nav } from "@/components/home/Nav";
import { Hero } from "@/components/home/Hero";
import { Boutique } from "@/components/home/Boutique";
import { BirthdayWorld } from "@/components/home/BirthdayWorld";
import { WeddingWorld } from "@/components/home/WeddingWorld";
import { RomanticUniverse } from "@/components/home/RomanticUniverse";
import { MemoryWorld } from "@/components/home/MemoryWorld";
import { HowItWorks } from "@/components/home/HowItWorks";
import { FinalSurprise } from "@/components/home/FinalSurprise";
import { Footer } from "@/components/home/Footer";

export default function HomePage() {
  return (
    <>
      <Nav />
      <main id="main">
        <Hero />
        <Boutique />
        <BirthdayWorld />
        <WeddingWorld />
        <RomanticUniverse />
        <MemoryWorld />
        <HowItWorks />
        <FinalSurprise />
      </main>
      <Footer />
    </>
  );
}
