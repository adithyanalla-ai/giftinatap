"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { Sprite } from "@/components/ui/Art";
import { NotConfiguredError, publishing } from "@/lib/publishing";
import { ACCENTS } from "@/lib/templates/registry";
import type { AccentId, GiftContent, PhotoSlot } from "@/lib/templates/types";
import { buildIcs, zonedDate } from "@/lib/format";

export interface TemplateProps {
  content: GiftContent;
}

export const accentVars = (id: AccentId): React.CSSProperties =>
  ({ ["--accent" as string]: ACCENTS[id].main, ["--accent-soft" as string]: ACCENTS[id].soft }) as React.CSSProperties;

export const x = (c: GiftContent, key: string, fallback = "") => c.extras[key]?.trim() || fallback;

export function useCountdown(target: Date | null) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  if (!target || now === null) return null;
  const diff = target.getTime() - now;
  if (diff <= 0) return { done: true, d: 0, h: 0, m: 0, s: 0 };
  const s = Math.floor(diff / 1000);
  return { done: false, d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

/** Respects the configured date AND timezone. Never shows negative values: an expired event shows a meaningful state. */
export function Countdown({ date, time, tz, expiredText = "This celebration has taken place. Thank you for being part of it.", className = "", labelClass = "" }: { date: string; time: string; tz?: string; expiredText?: string; className?: string; labelClass?: string }) {
  const cd = useCountdown(zonedDate(date, time, tz));
  if (!date) return null;
  if (!cd) return <div className={`h-20 ${className}`} aria-hidden />;
  if (cd.done) return <p className={`mx-auto max-w-sm text-center font-heading text-xl italic ${className}`}>{expiredText}</p>;
  const cells: [number, string][] = [[cd.d, "Days"], [cd.h, "Hours"], [cd.m, "Minutes"], [cd.s, "Seconds"]];
  return (
    <div className={`flex justify-center gap-3 sm:gap-5 ${className}`} role="timer" aria-label={`${cd.d} days, ${cd.h} hours and ${cd.m} minutes to go`}>
      {cells.map(([n, l]) => (
        <div key={l} className="min-w-[3.6rem] text-center">
          <div className="font-heading text-4xl tabular-nums sm:text-5xl">{String(n).padStart(2, "0")}</div>
          <div className={`mt-1 text-[0.65rem] uppercase tracking-[0.18em] opacity-70 ${labelClass}`}>{l}</div>
        </div>
      ))}
    </div>
  );
}

/** Downloads a real .ics file generated in the browser. Nothing is sent anywhere. */
export function AddToCalendar({ title, date, time, tz, location, description, className = "" }: { title: string; date: string; time: string; tz?: string; location?: string; description?: string; className?: string }) {
  const start = zonedDate(date, time, tz);
  if (!start) return null;
  const download = () => {
    const blob = new Blob([buildIcs({ title, start, location, description })], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.replace(/[^\w]+/g, "-").toLowerCase()}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <button type="button" onClick={download} className={className || "btn btn-ghost !min-h-11 !px-5 !py-2 text-sm"}>Add to Calendar</button>;
}

/** A photo, or an honest placeholder when none has been added. */
export function PhotoFrame({ slot, className = "", fit = "cover", sprite = "el-flower-lavender" }: { slot?: PhotoSlot; className?: string; fit?: "cover" | "contain"; sprite?: string }) {
  if (slot?.src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={slot.src} alt={slot.caption || "Photograph"} className={`h-full w-full ${fit === "cover" ? "object-cover" : "object-contain"} ${className}`} draggable={false} />;
  }
  return (
    <div className={`flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-blush to-lavender text-plum/85 ${className}`} role="img" aria-label="Photo placeholder">
      <Sprite name={sprite} sizes="56px" className="h-auto w-10 opacity-90" />
      <span className="text-[0.65rem] font-medium uppercase tracking-[0.14em]">Your photo here</span>
    </div>
  );
}

export function Confetti({ burst }: { burst: number }) {
  if (!burst) return null;
  const colors = ["#FFB8A0", "#DCD3F5", "#F6D9E3", "#E2BC76", "#6B3657", "#FFF8F0"];
  return (
    <div key={burst} aria-hidden className="pointer-events-none fixed inset-0 z-[70] overflow-hidden">
      {Array.from({ length: 48 }).map((_, i) => {
        const a = (i / 48) * Math.PI * 2;
        const d = 160 + (i % 6) * 70;
        return (
          <span
            key={i}
            className="absolute left-1/2 top-[45%] block h-2.5 w-2 rounded-[2px]"
            style={{
              background: colors[i % colors.length],
              ["--tx" as string]: `${Math.cos(a) * d}px`,
              ["--ty" as string]: `${Math.sin(a) * d - 80}px`,
              ["--tr" as string]: `${i * 47}deg`,
              animation: `confetti-burst ${1.1 + (i % 5) * 0.12}s cubic-bezier(.2,.7,.3,1) forwards`,
            }}
          />
        );
      })}
    </div>
  );
}

/**
 * Where RSVPs go. Only the public recipient page provides a slug; previews, the studio and demo pages do not, so they can never write a
 * response. (Context, not a prop, so no template needs to know about it.)
 */
const RsvpContext = createContext<{ slug: string } | null>(null);
export const RsvpProvider = RsvpContext.Provider;
/** The "sample" caption shown under preview RSVP forms; absent on a live invitation. */
export function RsvpSampleNote({ className = "" }: { className?: string }) {
  return useContext(RsvpContext) ? null : <p className={className}>Sample RSVP: nothing is sent or saved.</p>;
}

/** RSVP form. On a published invitation it saves the response for the hosts; everywhere else it saves nothing and says so. */
export function RsvpForm({ tone = "light", accent }: { tone?: "light" | "dark"; accent?: string }) {
  const [name, setName] = useState("");
  const [attending, setAttending] = useState<"yes" | "no" | "maybe">("yes");
  const [guests, setGuests] = useState(1);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const target = useContext(RsvpContext);
  const dark = tone === "dark";
  const field = `w-full rounded-xl border px-4 py-3 text-base focus:outline-none ${dark ? "border-white/25 bg-white/10 text-ivory placeholder:text-ivory/50" : "border-black/15 bg-white/80 text-charcoal"}`;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice("");
    if (name.trim().length < 2) {
      setError("Please enter your name.");
      return;
    }
    setError("");
    if (target) {
      setBusy(true);
      try {
        const r = await fetch("/api/rsvp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug: target.slug, name: name.trim(), attending, guests }) });
        const j = (await r.json().catch(() => ({}))) as { ok?: boolean; message?: string; code?: string };
        if (r.ok && j.ok) { setDone(true); setNotice(""); }
        else setNotice(j.message ?? "We couldn't send your reply. Please try again.");
      } catch { setNotice("We couldn't reach the server. Check your connection and try again."); }
      finally { setBusy(false); }
      return;
    }
    try {
      await publishing.submitRsvp("preview", { name: name.trim(), attending, guests });
    } catch (err) {
      setNotice(err instanceof NotConfiguredError ? "RSVP collection isn't connected in this preview. Once the invitation is published, responses will be saved for the hosts. Nothing was sent." : "Something went wrong. Please try again.");
    }
  };

  if (done) return <p role="status" className={`mx-auto max-w-md rounded-xl px-4 py-4 text-center text-base ${dark ? "bg-white/10" : "bg-black/5"}`}>Thank you{name.trim() ? `, ${name.trim().split(" ")[0]}` : ""}. Your reply has been sent to the hosts.</p>;
  return (
    <form onSubmit={submit} noValidate className="mx-auto max-w-md space-y-4 text-left" style={accent ? { ["--accent" as string]: accent } : undefined}>
      <div>
        <label htmlFor="rsvp-name" className="mb-1 block text-sm font-medium">Your name</label>
        <input id="rsvp-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className={field} aria-invalid={!!error} aria-describedby={error ? "rsvp-err" : undefined} autoComplete="name" />
        {error && <p id="rsvp-err" className="mt-1 text-sm text-red-600">{error}</p>}
      </div>
      <fieldset>
        <legend className="mb-1 text-sm font-medium">Will you attend?</legend>
        <div className="flex gap-2">
          {(["yes", "maybe", "no"] as const).map((v) => (
            <label key={v} className={`flex-1 cursor-pointer rounded-xl border px-3 py-2.5 text-center text-sm capitalize ${attending === v ? "border-[var(--accent)] bg-white font-semibold text-midnight ring-2 ring-[var(--accent)]" : dark ? "border-white/25" : "border-black/15 bg-white/70"}`}>
              <input type="radio" name="attending" value={v} checked={attending === v} onChange={() => setAttending(v)} className="sr-only" />
              {v === "yes" ? "Joyfully yes" : v === "no" ? "Regretfully no" : "Maybe"}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="rsvp-guests" className="mb-1 block text-sm font-medium">Number of guests</label>
        <input id="rsvp-guests" type="number" min={1} max={10} value={guests} onChange={(e) => setGuests(Math.min(10, Math.max(1, Number(e.target.value) || 1)))} className={field} />
      </div>
      <button type="submit" disabled={busy} className="btn w-full bg-midnight text-white ring-2 ring-[var(--accent)] disabled:opacity-60">{busy ? "Sending…" : "Send RSVP"}</button>
      {notice && <p role="status" className={`rounded-xl px-4 py-3 text-sm ${dark ? "bg-white/10" : "bg-black/5"}`}>{notice}</p>}
    </form>
  );
}

export function Section({ children, className = "", id }: { children: React.ReactNode; className?: string; id?: string }) {
  return <section id={id} className={`px-6 py-16 sm:py-24 ${className}`}>{children}</section>;
}
