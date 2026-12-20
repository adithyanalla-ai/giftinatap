import { Reveal } from "@/components/ui/Reveal";
import { Sprite } from "@/components/ui/Art";
import { HowDemo } from "./HowDemo";

const STEPS = [
  { n: "01", title: "Find your surprise", body: "Browse and experience our sample websites.", sprite: "el-mini-gift" },
  { n: "02", title: "Make it personal", body: "Add names, photos, messages and meaningful details.", sprite: "el-flower-pink" },
  { n: "03", title: "Make their day", body: "Preview your personalised creation and share it when publishing is enabled.", sprite: "el-star-gold" },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-title" className="relative overflow-hidden px-5 py-16 sm:px-8 sm:py-20">
      <div className="mx-auto max-w-6xl">
        <Reveal className="max-w-2xl">
          <p className="text-[0.78rem] font-medium uppercase tracking-[0.22em] text-plum/85">How it works</p>
          <h2 id="how-title" className="mt-3 text-4xl font-medium leading-[1.05] text-midnight sm:text-5xl">
            Three little steps to a <em className="italic text-plum">big surprise.</em>
          </h2>
        </Reveal>

        <div className="relative mt-14">
          {/* ribbon: horizontal on desktop */}
          <svg
            aria-hidden
            viewBox="0 0 1000 120"
            preserveAspectRatio="none"
            className="pointer-events-none absolute left-0 top-[22px] hidden h-24 w-full lg:block"
          >
            <path d="M0 60 C 120 10, 240 110, 360 60 S 600 10, 720 60 S 900 100, 1000 50" fill="none" stroke="#FFB8A0" strokeWidth="3" strokeLinecap="round" strokeDasharray="2 10" />
          </svg>
          {/* ribbon: vertical on mobile */}
          <span aria-hidden className="absolute bottom-6 left-[27px] top-6 w-px bg-gradient-to-b from-peach via-gold to-peach lg:hidden" />

          <ol className="relative grid gap-12 lg:grid-cols-3 lg:gap-10">
            {STEPS.map((s, i) => (
              <li key={s.n}>
                <Reveal delay={i * 120} className="flex gap-5 lg:block">
                  <span className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-gold/60 bg-ivory shadow-soft lg:h-[4.2rem] lg:w-[4.2rem]">
                    <span className="font-heading text-lg italic text-plum lg:text-xl">{s.n}</span>
                    <Sprite name={s.sprite} sizes="40px" className="absolute -right-3 -top-3 h-auto w-7 lg:-right-4 lg:-top-4 lg:w-8" />
                  </span>
                  <div className="lg:mt-6">
                    <h3 className="text-2xl font-medium text-midnight sm:text-[1.7rem]">{s.title}</h3>
                    <p className="mt-2 max-w-xs text-charcoal/75">{s.body}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
        <HowDemo />
      </div>
    </section>
  );
}
