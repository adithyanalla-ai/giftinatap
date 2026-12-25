"use client";

import Link from "next/link";
import { PhotoboothProvider, type BoothApi } from "@/components/photobooth/context";
import { ActionBar, ActionBarSpacer } from "@/components/preview/ActionBar";
import { disposeAudio, enableSound, disableSound, sceneFor, soundStatus } from "@/lib/sound";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { TemplateRenderer } from "@/templates/TemplateRenderer";
import { accentVars } from "@/templates/shared";
import { getTemplate, cloneSample, withSamplePhotos } from "@/lib/templates/registry";
import { getDraft, hydratePhotos, latestDraftFor } from "@/lib/storage/drafts";
import { useAccount } from "@/components/account/AccountProvider";
import { useResolvedMedia } from "@/components/media/useResolvedMedia";
import type { GiftContent, TemplateId } from "@/lib/templates/types";

export interface PreviewMessage {
  type: "giat:content";
  content: GiftContent;
}

function Inner({ templateId }: { templateId: TemplateId }) {
  const params = useSearchParams();
  const meta = getTemplate(templateId)!;
  const draftParam = params.get("draft");
  const { status: accountStatus } = useAccount();
  const mode = draftParam ? "draft" : "sample";
  const embed = params.get("embed") === "1";
  const [content, setContent] = useState<GiftContent>(() => (mode === "sample" ? withSamplePhotos(cloneSample(meta)) : cloneSample(meta)));
  const [ready, setReady] = useState(mode === "sample");
  const revoke = useRef<() => void>(() => {});
  // A saved draft can point at My Media items; the owner's signed-in session resolves them for display only (the studio frame already sends resolved content).
  const { display } = useResolvedMedia(content, mode === "draft" && !embed);
  const [audioOn, setAudioOn] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (mode !== "draft") return;
    if (accountStatus === "loading") return;   // wait until we know whose browser drafts may be opened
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
  }, [mode, templateId, draftParam, accountStatus]);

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

  // Gated scenes (envelope, seal, doors, gift) have nothing to scroll until they are opened. Say so, once, instead of
  // leaving the reader scrolling a page that does not move; and let them open it from the nudge.
  const [nudge, setNudge] = useState(false);
  const gate = useCallback(() => document.querySelector<HTMLElement>("[data-intro-gate]:not([disabled])"), []);
  // The docked bar reserves its own height at the end of the page; that reserve is not content to scroll to.
  const stuck = useCallback(() => {
    const reserve = document.querySelector<HTMLElement>("[data-testid=action-bar-spacer]")?.offsetHeight ?? 0;
    return document.documentElement.scrollHeight - reserve <= window.innerHeight + 4 && !!gate();
  }, [gate]);
  useEffect(() => {
    const hint = () => { if (stuck()) setNudge(true); };
    const key = (e: KeyboardEvent) => { if (["PageDown", "ArrowDown", " ", "End"].includes(e.key) && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) hint(); };
    window.addEventListener("wheel", hint, { passive: true });
    window.addEventListener("touchmove", hint, { passive: true });
    window.addEventListener("keydown", key);
    const poll = window.setInterval(() => { if (!stuck()) setNudge(false); }, 600);
    return () => { window.removeEventListener("wheel", hint); window.removeEventListener("touchmove", hint); window.removeEventListener("keydown", key); window.clearInterval(poll); };
  }, [stuck]);
  const openIntro = useCallback(() => { gate()?.click(); setNudge(false); }, [gate]);

  // Studio hosts talk to the embedded preview: skip the intro, or switch sound on inside the frame.
  useEffect(() => {
    if (!embed) return;
    const onMsg = (e: MessageEvent<{ type?: string; on?: boolean }>) => {
      if (e.origin !== window.location.origin) return;
      if (e.data?.type === "giat:skip-intro") openIntro();
      if (e.data?.type === "giat:sound") void (e.data.on ? enableSound() : Promise.resolve(disableSound())).then(() => window.parent.postMessage({ type: "giat:sound-state", status: soundStatus() }, window.location.origin));
    };
    window.addEventListener("message", onMsg);
    return () => { window.removeEventListener("message", onMsg); disposeAudio(); };
  }, [embed, openIntro]);

  // Where photobooth photos may go (see photobooth/context). Studio saves go to the parent editor, which stores
  // them with the draft's other photos on this device; every other mode is temporary.
  const booth = useMemo<BoothApi>(() => embed ? {
    mode: "studio",
    saveToGift: (blob, caption) => new Promise((resolve, reject) => {
      const id = Math.random().toString(36).slice(2);
      const done = (e: MessageEvent) => {
        if (e.origin !== window.location.origin || e.data?.type !== "giat:photobooth-saved" || e.data.id !== id) return;
        window.clearTimeout(t); window.removeEventListener("message", done);
        if (e.data.error) reject(new Error(e.data.error)); else resolve({ slot: e.data.slot, replaced: !!e.data.replaced });
      };
      const t = window.setTimeout(() => { window.removeEventListener("message", done); reject(new Error("The studio did not respond. Please try again.")); }, 8000);
      window.addEventListener("message", done);
      window.parent.postMessage({ type: "giat:photobooth-save", id, blob, caption }, window.location.origin);
    }),
  } : { mode: mode === "draft" ? "draft" : "sample" }, [embed, mode]);

  const pill = "fixed z-[80] inline-flex min-h-11 items-center gap-2 rounded-full border border-plum/20 bg-[#fff8f0]/95 px-4 text-sm font-medium text-plum shadow-soft backdrop-blur-sm";
  const exit = mode === "draft" ? `/create/${templateId}${draftParam && draftParam !== "1" ? `?d=${draftParam}` : ""}` : "/#collection";

  return (
    <div style={accentVars(content.accent)}>
      {!embed && (
        <Link href={exit} aria-label={mode === "draft" ? "Back to editing" : "Exit sample and return to the collection"} className={`${pill} left-3 top-3`}>
          <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M12 4l-6 6 6 6" /></svg>
          {mode === "draft" ? "Back to editing" : "Exit"}
        </Link>
      )}
      {content.musicUrl && <audio ref={audio} src={content.musicUrl} loop preload="none" />}
      <div aria-busy={!ready}>
        {ready ? <PhotoboothProvider value={booth}><TemplateRenderer templateId={templateId} content={embed ? content : display} /></PhotoboothProvider> : null}
      </div>
      {nudge && (
        <div role="status" data-testid="gate-nudge" className={`fixed inset-x-3 ${embed ? "bottom-3" : "bottom-24"} z-[85] mx-auto flex max-w-sm items-center justify-between gap-3 rounded-2xl border border-plum/20 bg-[#fff8f0] px-4 py-3 text-sm text-plum shadow-object`}>
          <span>Open the opening scene to keep scrolling.</span>
          <button type="button" onClick={openIntro} className="min-h-11 shrink-0 rounded-full bg-plum px-4 font-medium text-ivory">Open it</button>
        </div>
      )}
      {!embed && (
        <>
          <ActionBarSpacer />
          <ActionBar scene={sceneFor(templateId)}>
            {content.musicUrl && <button type="button" onClick={toggleAudio} aria-pressed={audioOn} className="inline-flex min-h-11 items-center rounded-full border border-plum/40 bg-white px-4 text-sm font-medium text-plum">{audioOn ? "Pause music" : "Play music"}</button>}
            {mode === "sample" ? (
              <Link href={`/create/${templateId}`} data-testid="make-this-mine" className="btn btn-primary whitespace-nowrap !min-h-11 !px-5 !py-2 text-sm">Make This Mine</Link>
            ) : (
              <Link href={exit} className="btn btn-primary !min-h-11 !px-5 !py-2 text-sm">Back to editing</Link>
            )}
          </ActionBar>
        </>
      )}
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
