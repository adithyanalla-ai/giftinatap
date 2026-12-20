"use client";

import { useEffect, useRef } from "react";

/** Accessible confirmation (native dialog: focus trap, Esc to cancel, focus returns to the opener). */
export function ConfirmDialog({ open, title, body, confirmLabel, danger = false, onConfirm, onCancel }: { open: boolean; title: string; body: string; confirmLabel: string; danger?: boolean; onConfirm: () => void; onCancel: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby="cd-t" aria-describedby="cd-b" onCancel={(e) => { e.preventDefault(); onCancel(); }} className="m-auto w-[min(92vw,26rem)] rounded-3xl bg-ivory p-6 text-midnight shadow-object backdrop:bg-midnight/60">
      <h2 id="cd-t" className="text-xl font-medium">{title}</h2>
      <p id="cd-b" className="mt-2 text-sm text-charcoal/80">{body}</p>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" autoFocus onClick={onCancel} className="btn btn-ghost !min-h-11 !px-5 !py-2 text-sm">Cancel</button>
        <button type="button" onClick={onConfirm} className={`btn !min-h-11 !px-5 !py-2 text-sm ${danger ? "!bg-[#9b2c3f] text-white" : "btn-primary"}`}>{confirmLabel}</button>
      </div>
    </dialog>
  );
}
