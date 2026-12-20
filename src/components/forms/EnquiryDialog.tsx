"use client";

import { useEffect, useRef, useState } from "react";
import { EnquiryForm } from "./EnquiryForm";
import type { SubmissionType } from "@/lib/submissions/model";

/** Button that opens a native modal dialog (focus trap, Esc, focus returns to the button) containing an EnquiryForm. */
export function EnquiryDialog({ label, type, templateId, packId, title, intro, className = "btn btn-ghost", messageLabel, messageOptional, submitLabel }: {
  label: string; type: SubmissionType; templateId?: string; packId?: string; title: string; intro?: string; className?: string; messageLabel?: string; messageOptional?: boolean; submitLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <>
      <button ref={btn} type="button" className={className} aria-haspopup="dialog" onClick={() => setOpen(true)}>{label}</button>
      <dialog ref={ref} aria-labelledby={`enq-${type}-t`} onClose={() => { setOpen(false); btn.current?.focus(); }} onCancel={() => setOpen(false)}
        onClick={(e) => { if (e.target === ref.current) setOpen(false); }}
        className="m-auto max-h-[92dvh] w-[min(94vw,30rem)] overflow-y-auto rounded-3xl bg-ivory p-6 text-midnight shadow-object backdrop:bg-midnight/60">
        <div className="flex items-start justify-between gap-3">
          <h2 id={`enq-${type}-t`} className="text-2xl font-medium">{title}</h2>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="-mr-2 -mt-2 inline-flex h-11 w-11 items-center justify-center rounded-full text-plum hover:bg-plum/5">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        {open && <div className="mt-3"><EnquiryForm type={type} templateId={templateId} packId={packId} intro={intro} messageLabel={messageLabel} messageOptional={messageOptional} submitLabel={submitLabel} /></div>}
      </dialog>
    </>
  );
}
