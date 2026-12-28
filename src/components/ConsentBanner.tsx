"use client";
import { useEffect, useState } from "react";

const KEY = "giat:consent-analytics";
const configured = process.env.NEXT_PUBLIC_ANALYTICS_ENABLED === "true" && /^https:\/\//.test(process.env.NEXT_PUBLIC_ANALYTICS_ENDPOINT ?? "");

function read(): string | null { try { return window.localStorage.getItem(KEY); } catch { return null; } }
function write(v: "granted" | "denied") { try { window.localStorage.setItem(KEY, v); } catch { /* storage blocked: choice is not remembered, measurement stays off */ } window.dispatchEvent(new Event("giat-consent")); }

function useChoice() {
  const [choice, setChoice] = useState<string | null | undefined>(undefined);
  useEffect(() => { const f = () => setChoice(read()); f(); window.addEventListener("giat-consent", f); return () => window.removeEventListener("giat-consent", f); }, []);
  return choice;
}

/** Shown only when optional measurement is configured and no choice has been made. Declining is as easy as accepting. */
export function ConsentBanner() {
  const choice = useChoice();
  if (!configured || choice !== null) return null;
  return (
    <div role="region" aria-label="Measurement choice" data-testid="consent-banner" className="fixed inset-x-3 bottom-3 z-[60] mx-auto max-w-xl rounded-2xl border border-plum/20 bg-ivory p-4 text-sm text-charcoal shadow-xl">
      <p>May we count simple, anonymous visits (never names, messages, photos or private gift links) to improve the site? <a className="text-plum underline" href="/cookies">Details</a></p>
      <div className="mt-3 flex gap-3">
        <button type="button" onClick={() => write("denied")} className="min-h-11 rounded-full border border-plum px-5 text-plum">No thanks</button>
        <button type="button" onClick={() => write("granted")} className="min-h-11 rounded-full bg-plum px-5 text-ivory">Accept</button>
      </div>
    </div>
  );
}

/** Lets visitors review or change the choice. Says plainly when measurement is not switched on at all. */
export function ConsentSettings() {
  const choice = useChoice();
  if (!configured) return <p data-testid="consent-status" className="rounded-xl bg-lavender/40 px-4 py-3 text-sm">Optional measurement is not switched on for this site, so there is nothing to accept or decline.</p>;
  return (
    <div data-testid="consent-status" className="rounded-xl bg-lavender/40 px-4 py-3 text-sm">
      <p>Current choice: <strong>{choice === "granted" ? "Accepted" : choice === "denied" ? "Declined" : "Not chosen (treated as declined)"}</strong></p>
      <div className="mt-3 flex gap-3">
        <button type="button" onClick={() => write("denied")} className="min-h-11 rounded-full border border-plum px-5 text-plum">Decline</button>
        <button type="button" onClick={() => write("granted")} className="min-h-11 rounded-full bg-plum px-5 text-ivory">Accept</button>
      </div>
    </div>
  );
}
