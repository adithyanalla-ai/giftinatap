"use client";

import { useEffect, useState } from "react";
import { TemplateRenderer } from "@/templates/TemplateRenderer";
import { accentVars } from "@/templates/shared";
import type { GiftContent, TemplateId } from "@/lib/templates/types";

/**
 * Public recipient view: the SAME renderer as previews and the studio, with none of the editor chrome,
 * no "sample" labels (the content carries no sample art) and no sender-only information.
 * Music is offered, never started automatically.
 */
export function RecipientView({ templateId, content }: { templateId: TemplateId; content: GiftContent }) {
  const [audio, setAudio] = useState<HTMLAudioElement | null>(null);
  const [on, setOn] = useState(false);
  useEffect(() => () => { audio?.pause(); }, [audio]);
  return (
    <main id="main" style={accentVars(content.accent)}>
      {content.musicUrl && (
        <>
          <audio ref={setAudio} src={content.musicUrl} loop preload="none" />
          <button type="button" aria-pressed={on} onClick={() => { if (!audio) return; if (audio.paused) audio.play().then(() => setOn(true)).catch(() => setOn(false)); else { audio.pause(); setOn(false); } }} className="fixed right-3 top-3 z-[80] inline-flex min-h-11 items-center rounded-full bg-white/90 px-4 text-sm font-medium text-plum shadow-soft">{on ? "Pause music" : "Play music"}</button>
        </>
      )}
      <TemplateRenderer templateId={templateId} content={content} />
    </main>
  );
}
