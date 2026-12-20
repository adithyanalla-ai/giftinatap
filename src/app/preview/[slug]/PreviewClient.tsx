"use client";

import Link from "next/link";
import { AudioControls } from "@/components/ui/AudioControls";
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { TemplateRenderer } from "@/templates/TemplateRenderer";
import { accentVars } from "@/templates/shared";
import { getTemplate, cloneSample, withSamplePhotos } from "@/lib/templates/registry";
import { getDraft, hydratePhotos, latestDraftFor } from "@/lib/storage/drafts";
import type { GiftContent, TemplateId } from "@/lib/templates/types";

export interface PreviewMessage {
  type: "giat:content";
  content: GiftContent;
}

function Inner({ templateId }: { templateId: TemplateId }) {
  const params = useSearchParams();
  const meta = getTemplate(templateId)!;
  const draftParam = params.get("draft");
  const mode = draftParam ? "draft" : "sample";
  const embed = params.get("embed") === "1";
  const [content, setContent] = useState<GiftContent>(() => (mode === "sample" ? withSamplePhotos(cloneSample(meta)) : cloneSample(meta)));
  const [ready, setReady] = useState(mode === "sample");
  const revoke = useRef<() => void>(() => {});
  const [audioOn, setAudioOn] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (mode !== "draft") return;
    let live = true;
    const id = draftParam === "1" ? latestDraftFor(templateId)?.id : draftParam;
    const d = id ? getDraft(id) : null;
    if (!d) {
      setReady(true);
      return;
    }
    hydratePhotos(d.meta.id, d.content).then((r) => {
      if (!live) return r.revoke();
      revoke.current = r.revoke;
      setContent(r.content);
      setReady(true);
    });
    return () => {
      live = false;
      revoke.current();
    };
  }, [mode, templateId, draftParam]);

  useEffect(() => {
    if (!embed) return;
    // Embedded previews hide the scrollbar chrome; scrolling itself is untouched.
    const st = document.createElement("style");
    st.textContent = "html{scrollbar-width:none}html::-webkit-scrollbar{display:none}";
    document.head.appendChild(st);
    return () => st.remove();
  }, [embed]);

  useEffect(() => {
    if (!embed) return;
    const onMsg = (e: MessageEvent<PreviewMessage>) => {
      if (e.origin !== window.location.origin || e.data?.type !== "giat:content") return;
      setContent(e.data.content);
      setReady(true);
    };
    window.addEventListener("message", onMsg);
    window.parent.postMessage({ type: "giat:ready" }, window.location.origin);
    return () => window.removeEventListener("message", onMsg);
  }, [embed]);

  const toggleAudio = () => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) a.play().then(() => setAudioOn(true)).catch(() => setAudioOn(false));
    else {
      a.pause();
      setAudioOn(false);
    }
  };

  const pill = "fixed z-[80] inline-flex min-h-11 items-center gap-2 rounded-full bg-white/90 px-4 text-sm font-medium text-plum shadow-soft backdrop-blur-sm";

  return (
    <div style={accentVars(content.accent)}>
      {!embed && (
        <>
          <Link href={mode === "draft" ? `/create/${templateId}${draftParam && draftParam !== "1" ? `?d=${draftParam}` : ""}` : "/#collection"} aria-label={mode === "draft" ? "Back to editing" : "Exit sample and return to the collection"} className={`${pill} left-3 top-3`}>
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M12 4l-6 6 6 6" /></svg>
            {mode === "draft" ? "Back to editing" : "Exit"}
          </Link>
          {mode === "sample" && (
            <Link href={`/create/${templateId}`} className="btn btn-primary fixed bottom-4 left-1/2 z-[80] -translate-x-1/2 !min-h-11 !px-6 !py-2 text-sm shadow-object">
              Make This Mine
            </Link>
          )}
        </>
      )}
      {content.musicUrl && (
        <>
          <audio ref={audio} src={content.musicUrl} loop preload="none" />
          <button type="button" onClick={toggleAudio} aria-pressed={audioOn} className={`${pill} right-3 top-16`}>{audioOn ? "Pause music" : "Play music"}</button>
        </>
      )}
      <details className="fixed right-3 top-3 z-[80] rounded-2xl bg-white/90 text-plum shadow-soft backdrop-blur-sm">
        <summary className="inline-flex min-h-11 cursor-pointer items-center px-4 text-sm font-medium">Sound</summary>
        <div className="px-3 pb-3"><AudioControls scene="warm" /></div>
      </details>
      <div className={embed ? "" : "pb-20"} aria-busy={!ready}>
        {ready ? <TemplateRenderer templateId={templateId} content={content} /> : null}
      </div>
    </div>
  );
}

/** Server-rendered sample, so the page paints before JavaScript runs (the search-params read below otherwise forces client rendering). */
function SampleFallback({ templateId }: { templateId: TemplateId }) {
  const meta = getTemplate(templateId)!;
  return <TemplateRenderer templateId={templateId} content={withSamplePhotos(cloneSample(meta))} />;
}

export function PreviewClient({ templateId }: { templateId: TemplateId }) {
  return (
    <main id="main">
      <Suspense fallback={<SampleFallback templateId={templateId} />}>
        <Inner templateId={templateId} />
      </Suspense>
    </main>
  );
}
