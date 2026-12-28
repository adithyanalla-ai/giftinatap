"use client";

import { track } from "@/lib/analytics";
import { useRef, useState } from "react";
import { LIMITS, SUBMISSION_LABELS, validateSubmission, type FieldErrors, type SubmissionType } from "@/lib/submissions/model";

type Phase = "idle" | "sending" | "success" | "error" | "uncertain";
const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().replace(/-/g, "") : Math.random().toString(36).slice(2) + Date.now().toString(36));

/**
 * Explicit, voluntary enquiry form. It sends ONLY the fields below (+ the product reference). It never reads drafts,
 * photos or letters, and nothing is sent until the visitor presses Send. Success means "enquiry received", never "gift purchased".
 */
export function EnquiryForm({ type, templateId, packId, heading, intro, submitLabel = "Send enquiry", messageLabel = "Your message", messageOptional = false, onDone }: {
  type: SubmissionType; templateId?: string; packId?: string; heading?: string; intro?: string; submitLabel?: string; messageLabel?: string; messageOptional?: boolean; onDone?: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [serverMsg, setServerMsg] = useState("");
  const key = useRef(newKey());
  const busy = useRef(false);

  async function submit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (busy.current) return; // duplicate-click protection
    const f = new FormData(ev.currentTarget);
    const raw = {
      type, name: f.get("name"), email: f.get("email"), phone: f.get("phone") || undefined, message: f.get("message") || undefined,
      templateId, packId, sourcePage: window.location.pathname, privacyAck: f.get("privacyAck") === "on", requestKey: key.current, website: f.get("website") || undefined,
    };
    const v = validateSubmission(raw);
    if (!v.ok) { setErrors(v.errors); setPhase("idle"); return; }
    setErrors({}); busy.current = true; setPhase("sending");
    try {
      const res = await fetch("/api/submissions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(raw) });
      const j = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; errors?: FieldErrors; code?: string };
      if (res.ok && j.ok) { setPhase("success"); track("enquiry_submitted", { surface: "enquiry" }, String(Date.now())); onDone?.(); }
      else if (res.status === 422 && j.errors) { setErrors(j.errors); setPhase("idle"); }
      else if (j.code === "uncertain") { setServerMsg(j.message ?? ""); setPhase("uncertain"); }
      else { setServerMsg(j.message ?? "We couldn't send that. Please try again."); setPhase("error"); key.current = newKey(); }
    } catch {
      // Network failure after sending is ambiguous; keep the same key so a retry cannot deliver twice.
      setServerMsg("We couldn't confirm that your enquiry was sent. Please check your connection and try again."); setPhase("error");
    } finally { busy.current = false; }
  }

  if (phase === "success") {
    return (
      <div role="status" data-testid="enquiry-success" className="rounded-2xl border border-plum/15 bg-lavender/30 p-5">
        <p className="font-heading text-xl text-plum">Thank you, your enquiry has been received.</p>
        <p className="mt-2 text-sm text-charcoal/80">This confirms we received your enquiry. It isn&apos;t a purchase, and nothing has been published. Your drafts on this device are untouched.</p>
      </div>
    );
  }
  const err = (k: keyof FieldErrors) => errors[k];
  const field = "mt-1 w-full rounded-xl border border-plum/25 bg-white px-3 text-sm text-charcoal focus:border-plum focus:outline-none";
  return (
    <form onSubmit={submit} noValidate data-testid="enquiry-form" aria-label={heading ?? SUBMISSION_LABELS[type]} className="space-y-4">
      {heading && <h3 className="text-xl font-medium text-midnight">{heading}</h3>}
      {intro && <p className="text-sm text-charcoal/80">{intro}</p>}
      <div className="hidden" aria-hidden><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <div>
        <label htmlFor={`eq-name-${type}`} className="text-sm font-medium">Your name</label>
        <input id={`eq-name-${type}`} name="name" maxLength={LIMITS.name} autoComplete="name" aria-invalid={!!err("name")} aria-describedby={err("name") ? `eq-name-${type}-e` : undefined} className={`${field} h-11`} />
        {err("name") && <p id={`eq-name-${type}-e`} role="alert" className="mt-1 text-sm text-[#9b2c3f]">{err("name")}</p>}
      </div>
      <div>
        <label htmlFor={`eq-email-${type}`} className="text-sm font-medium">Email</label>
        <input id={`eq-email-${type}`} name="email" type="email" inputMode="email" maxLength={LIMITS.email} autoComplete="email" aria-invalid={!!err("email")} aria-describedby={err("email") ? `eq-email-${type}-e` : undefined} className={`${field} h-11`} />
        {err("email") && <p id={`eq-email-${type}-e`} role="alert" className="mt-1 text-sm text-[#9b2c3f]">{err("email")}</p>}
      </div>
      <div>
        <label htmlFor={`eq-phone-${type}`} className="text-sm font-medium">Phone <span className="font-normal text-charcoal/75">(optional)</span></label>
        <input id={`eq-phone-${type}`} name="phone" type="tel" inputMode="tel" maxLength={LIMITS.phone} autoComplete="tel" aria-invalid={!!err("phone")} aria-describedby={err("phone") ? `eq-phone-${type}-e` : undefined} className={`${field} h-11`} />
        {err("phone") && <p id={`eq-phone-${type}-e`} role="alert" className="mt-1 text-sm text-[#9b2c3f]">{err("phone")}</p>}
      </div>
      <div>
        <label htmlFor={`eq-msg-${type}`} className="text-sm font-medium">{messageLabel}{messageOptional && <span className="font-normal text-charcoal/75"> (optional)</span>}</label>
        <textarea id={`eq-msg-${type}`} name="message" rows={4} maxLength={LIMITS.message} aria-invalid={!!err("message")} aria-describedby={err("message") ? `eq-msg-${type}-e` : `eq-msg-${type}-h`} className={`${field} py-2`} />
        <p id={`eq-msg-${type}-h`} className="mt-1 text-xs text-charcoal/75">Please don&apos;t paste private letters or photos here. Only your enquiry is sent.</p>
        {err("message") && <p id={`eq-msg-${type}-e`} role="alert" className="mt-1 text-sm text-[#9b2c3f]">{err("message")}</p>}
      </div>
      <div>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="privacyAck" aria-invalid={!!err("privacyAck")} className="mt-1 h-5 w-5 shrink-0 accent-[#6B3657]" />
          <span>I&apos;ve read the <a href="/privacy#enquiries" target="_blank" rel="noopener noreferrer" className="text-plum underline">privacy notice</a>: my enquiry details are passed to Formspree, our enquiry-handling provider.</span>
        </label>
        {err("privacyAck") && <p role="alert" className="mt-1 text-sm text-[#9b2c3f]">{err("privacyAck")}</p>}
      </div>
      <div aria-live="polite" className="min-h-0">
        {phase === "error" && <p role="alert" data-testid="enquiry-error" className="rounded-xl bg-[#fbeaed] p-3 text-sm text-[#7a1f30]">{serverMsg}</p>}
        {phase === "uncertain" && <p role="alert" data-testid="enquiry-uncertain" className="rounded-xl bg-[#fff4dc] p-3 text-sm text-[#5c4300]">{serverMsg}</p>}
      </div>
      <button type="submit" disabled={phase === "sending" || phase === "uncertain"} className="btn btn-primary w-full disabled:cursor-not-allowed disabled:opacity-60">{phase === "sending" ? "Sending…" : submitLabel}</button>
    </form>
  );
}
