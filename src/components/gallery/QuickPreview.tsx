"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { TemplateMeta } from "@/lib/templates/types";

interface Props {
  template: TemplateMeta | null;
  onClose: () => void;
}

/**
 * Accessible modal preview. Renders the REAL template route in embed mode inside
 * an iframe (mobile or desktop viewport), so it can never drift from the product.
 * Uses the native <dialog> element for focus trapping + Esc, and pushes a history
 * entry so the browser Back button closes it.
 */
export function QuickPreview({ template, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [device, setDevice] = useState<"mobile" | "desktop">("mobile");
  const [run, setRun] = useState(0);
  const closedByPop = useRef(false);

  const close = useCallback(() => {
    if (!closedByPop.current && window.history.state?.giatPreview) {
      window.history.back(); // popstate handler will call onClose
      return;
    }
    onClose();
  }, [onClose]);

  useEffect(() => {
    const d = ref.current;
    if (!d || !template) return;
    closedByPop.current = false;
    setRun(0);
    window.history.pushState({ giatPreview: template.id }, "");
    if (!d.open) d.showModal();
    const onPop = () => {
      closedByPop.current = true;
      onClose();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (d.open) d.close();
    };
  }, [template, onClose]);

  if (!template) return null;
  const src = `/preview/${template.slug}?embed=1`;
  const mobile = device === "mobile";

  return (
    <dialog
      ref={ref}
      aria-labelledby="qp-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      className="fixed inset-0 m-0 h-[100dvh] max-h-none w-screen max-w-none bg-transparent p-0 backdrop:bg-midnight/80 backdrop:backdrop-blur-sm"
    >
      <div className="flex h-full flex-col bg-[#241d35] text-ivory sm:m-4 sm:h-[calc(100dvh-2rem)] sm:rounded-[2rem] sm:border sm:border-gold/30">
        <header className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6">
          <div className="min-w-0 flex-1">
            <p className="hidden text-[0.68rem] uppercase tracking-[0.2em] text-gold sm:block">Quick preview · sample content</p>
            <h2 id="qp-title" className="truncate font-heading text-xl">{template.name}</h2>
          </div>
          <div role="group" aria-label="Preview size" className="hidden rounded-full border border-ivory/25 p-0.5 sm:flex">
            {(["mobile", "desktop"] as const).map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={device === d}
                onClick={() => setDevice(d)}
                className={`min-h-10 rounded-full px-4 text-sm capitalize transition-colors ${device === d ? "bg-gold text-midnight" : "text-ivory/80 hover:text-ivory"}`}
              >
                {d}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => setRun((r) => r + 1)} className="min-h-10 rounded-full border border-ivory/25 px-4 text-sm hover:bg-ivory/10">
            Restart
          </button>
          <button type="button" onClick={close} className="min-h-10 rounded-full bg-ivory px-4 text-sm font-medium text-midnight" autoFocus>
            Close
          </button>
        </header>

        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden sm:px-6 sm:pb-2" style={{ background: "radial-gradient(60% 70% at 50% 45%, rgba(226,188,118,0.14), transparent 70%)" }}>
          <div
            className={`relative overflow-hidden bg-midnight transition-[width] duration-500 [transition-timing-function:var(--ease-soft)] ${
              mobile
                ? "h-full w-full sm:h-[min(100%,880px)] sm:w-auto sm:aspect-[9/19.5] sm:max-w-full sm:rounded-[2.4rem] sm:border-[9px] sm:border-[#ecdcc4] sm:shadow-[0_30px_80px_-20px_rgba(0,0,0,0.7)]"
                : "h-full w-full sm:rounded-2xl sm:border sm:border-ivory/20 sm:shadow-[0_30px_80px_-20px_rgba(0,0,0,0.7)]"
            }`}
          >
            <iframe
              key={`${template.id}-${run}-${device}`}
              src={src}
              title={`${template.name} live sample`}
              className="h-full w-full border-0"
              allow="autoplay"
            />
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-center gap-3 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-6">
          <Link href={`/preview/${template.slug}`} className="btn btn-light !min-h-11 !px-5 !py-2 text-sm">Open Full Experience</Link>
          <Link href={`/create/${template.id}`} className="btn btn-gold !min-h-11 !px-5 !py-2 text-sm">Make It Yours</Link>
        </footer>
      </div>
    </dialog>
  );
}
