"use client";

import Image from "next/image";
import { Art } from "@/components/ui/Art";
import { Reveal } from "@/components/ui/Reveal";
import { formatLongDate, formatTime, parseSchedule } from "@/lib/format";
import { Countdown, x, type TemplateProps } from "./shared";

const Border = () => (
  <div aria-hidden className="mx-auto my-8 flex items-center justify-center gap-3 text-[#e2bc76]">
    <span className="h-px w-16 bg-current" /> <span className="rotate-45 border border-current p-1" /> <span className="h-px w-16 bg-current" />
  </div>
);

export function SacredBeginnings({ content: c }: TemplateProps) {
  const p1 = x(c, "partner1", "Bride");
  const p2 = x(c, "partner2", "Groom");
  const schedule = parseSchedule(x(c, "schedule"));
  return (
    <div className="min-h-full bg-[#4a1226] text-[#fdf3e3]">
      <section className="relative flex min-h-[100svh] items-center justify-center overflow-hidden px-6 text-center">
        <Image src="/assets/world-wedding.webp" alt="" fill priority sizes="100vw" className="ken object-cover opacity-45" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-[#4a1226]/80 via-[#4a1226]/40 to-[#4a1226]" />
        <div className="relative">
          <p className="telugu text-2xl text-[#e2bc76]">శుభ వివాహ ఆహ్వానం</p>
          <p className="mt-1 text-xs uppercase tracking-[0.35em] text-[#e2bc76]/80">{c.occasion || "Wedding"} invitation</p>
          <Border />
          <h1 className="font-heading text-[clamp(3rem,13vw,6.5rem)] font-light leading-[0.95]">
            {p1}
            <span className="block text-[0.32em] italic text-[#e2bc76]">weds</span>
            {p2}
          </h1>
          <div className="mx-auto mt-8 w-28"><Art asset="occasionFestival" alt="" sizes="112px" priority className="float h-auto w-full" /></div>
        </div>
      </section>

      <Reveal as="section" className="px-6 py-16 text-center">
        <p className="mx-auto max-w-lg font-heading text-xl italic leading-relaxed">{c.message}</p>
        <Border />
        <div className="mx-auto grid max-w-2xl gap-8 sm:grid-cols-2">
          <div><p className="text-xs uppercase tracking-[0.25em] text-[#e2bc76]">The bride</p><p className="mt-2 font-heading text-2xl">{p1}</p><p className="mt-1 text-sm text-[#fdf3e3]/75">{x(c, "family1")}</p></div>
          <div><p className="text-xs uppercase tracking-[0.25em] text-[#e2bc76]">The groom</p><p className="mt-2 font-heading text-2xl">{p2}</p><p className="mt-1 text-sm text-[#fdf3e3]/75">{x(c, "family2")}</p></div>
        </div>
      </Reveal>

      <section className="mx-4 rounded-3xl border border-[#e2bc76]/50 px-6 py-14 text-center">
        <p className="text-xs uppercase tracking-[0.3em] text-[#e2bc76]">Muhurtham</p>
        <p className="mt-3 font-heading text-3xl">{formatLongDate(c.eventDate)}</p>
        {c.eventTime && <p className="mt-1 text-lg">{formatTime(c.eventTime)}</p>}
        <div className="mt-8"><Countdown date={c.eventDate} time={c.eventTime} /></div>
      </section>

      {schedule.length > 0 && (
        <section className="px-6 py-20">
          <h2 className="text-center font-heading text-4xl">Ceremonies</h2>
          <ul className="mx-auto mt-10 max-w-md divide-y divide-[#e2bc76]/30">
            {schedule.map((s) => (
              <li key={s.what} className="flex items-baseline justify-between gap-4 py-4">
                <span className="font-heading text-xl">{s.what}</span>
                <span className="text-right text-sm text-[#e2bc76]">{s.when}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="px-6 pb-24 text-center">
        <Border />
        <h2 className="font-heading text-3xl">Venue</h2>
        <p className="mt-3 font-heading text-2xl text-[#e2bc76]">{c.location}</p>
        <p className="mt-1 text-[#fdf3e3]/75">{x(c, "venueAddress")}</p>
        <p className="telugu mt-10 text-lg text-[#e2bc76]">మీ రాక మాకు ఆనందం</p>
        <p className="mt-1 text-sm text-[#fdf3e3]/70">Your presence is our joy</p>
      </section>
    </div>
  );
}
