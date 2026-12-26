import Link from "next/link";
import { GiftBoxStage } from "./GiftBoxStage";

export function Hero() {
  return (
    <section id="top" aria-labelledby="hero-title" className="relative overflow-x-clip">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(60% 60% at 82% 38%, rgba(246,217,227,0.75), transparent 70%), radial-gradient(45% 50% at 8% 8%, rgba(220,211,245,0.55), transparent 70%), radial-gradient(40% 40% at 50% 100%, rgba(255,184,160,0.22), transparent 70%)",
        }}
      />
      <div className="relative mx-auto grid max-w-7xl gap-x-10 gap-y-7 px-5 pb-6 pt-7 sm:px-8 lg:grid-cols-[1.02fr_1fr] lg:items-center lg:pb-8 lg:pt-8">
        <div className="lg:col-start-1 lg:row-start-1 lg:self-end">
          <p className="mb-4 inline-flex items-center gap-2 text-[0.78rem] font-medium uppercase tracking-[0.22em] text-plum/80">
            <span className="h-px w-8 bg-gold" />
            A little tap. A big surprise.
          </p>
          <h1
            id="hero-title"
            className="text-[clamp(2.7rem,min(8.6vw,11.5svh),5.9rem)] font-medium leading-[0.98] text-midnight"
          >
            Turn a little tap into a{" "}
            <em className="font-medium italic text-plum">big feeling.</em>
          </h1>
          <p className="mt-5 max-w-xl text-[1.02rem] leading-relaxed text-charcoal/80 sm:text-lg">
            Turn your favourite memories, heartfelt words and special moments into a magical website made just for them.
          </p>
        </div>

        <div className="order-3 lg:order-none lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <GiftBoxStage />
        </div>

        <div className="order-2 flex flex-wrap items-center gap-3 lg:order-none lg:col-start-1 lg:row-start-2 lg:self-start">
          <Link href="/#collection" className="btn btn-primary">
            Explore Gifts
          </Link>
          <Link href="/#how-it-works" className="btn btn-ghost">
            See How It Works
          </Link>
        </div>
      </div>
    </section>
  );
}
