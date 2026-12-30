"use client";

import { useMemo } from "react";
import { TemplateRenderer } from "@/templates/TemplateRenderer";
import { ActionBar, ActionBarSpacer } from "@/components/preview/ActionBar";
import { sanitizeGiftContent } from "@/lib/media/policy";
import { RsvpProvider, accentVars } from "@/templates/shared";
import type { GiftContent, TemplateId } from "@/lib/templates/types";

/**
 * Public recipient view: the SAME renderer as previews and the studio, with none of the editor chrome,
 * no "sample" labels (the content carries no sample art) and no sender-only information.
 * No music (V6.0.1): old music settings are stripped here as a last line of defence before anything renders.
 */
export function RecipientView({ templateId, content: raw, rsvpSlug }: { templateId: TemplateId; content: GiftContent; rsvpSlug?: string }) {
  const content = useMemo(() => sanitizeGiftContent(raw), [raw]);
  return (
    <main id="main" style={accentVars(content.accent)}>
      <RsvpProvider value={rsvpSlug ? { slug: rsvpSlug } : null}><TemplateRenderer templateId={templateId} content={content} /></RsvpProvider>
      <ActionBarSpacer />
      {/* Recipients get optional short sound effects only. No music, no creator controls, no purchase actions. */}
      <ActionBar label="Sound effects" />
    </main>
  );
}
