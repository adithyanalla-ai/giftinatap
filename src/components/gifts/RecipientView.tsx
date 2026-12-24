"use client";

import { useEffect, useState } from "react";
import { TemplateRenderer } from "@/templates/TemplateRenderer";
import { ActionBar, ActionBarSpacer } from "@/components/preview/ActionBar";
import { sceneFor } from "@/lib/sound";
import { RsvpProvider, accentVars } from "@/templates/shared";
import type { GiftContent, TemplateId } from "@/lib/templates/types";

/**
 * Public recipient view: the SAME renderer as previews and the studio, with none of the editor chrome,
 * no "sample" labels (the content carries no sample art) and no sender-only information.
 * Music is offered, never started automatically.
 */
export function RecipientView({ templateId, content, rsvpSlug }: { templateId: TemplateId; content: GiftContent; rsvpSlug?: string }) {
  const [audio, setAudio] = useState<HTMLAudioElement | null>(null);
  const [on, setOn] = useState(false);
  useEffect(() => () => { audio?.pause(); }, [audio]);
  return (
    <main id="main" style={accentVars(content.accent)}>
      {content.musicUrl && (
        <>
          <audio ref={setAudio} src={content.musicUrl} loop preload="none" />
        </>
      )}
      <RsvpProvider value={rsvpSlug ? { slug: rsvpSlug } : null}><TemplateRenderer templateId={templateId} content={content} /></RsvpProvider>
      <ActionBarSpacer />
      {/* Recipients get sound and their creator's music only. No creator controls, no purchase actions. */}
      <ActionBar scene={sceneFor(templateId)} label="Sound controls">
        {content.musicUrl && <button type="button" aria-pressed={on} onClick={() => { if (!audio) return; if (audio.paused) audio.play().then(() => setOn(true)).catch(() => setOn(false)); else { audio.pause(); setOn(false); } }} className="inline-flex min-h-11 items-center rounded-full border border-plum/40 bg-white px-4 text-sm font-medium text-plum">{on ? "Pause music" : "Play music"}</button>}
      </ActionBar>
    </main>
  );
}
