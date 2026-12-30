"use client";
import { MediaPlayer } from "./MediaPlayer";
import { chaptersFor } from "@/lib/media/chapters";
import type { GiftContent, TemplateId } from "@/lib/templates/types";

/**
 * The customer's own short videos (silent), shown as labelled moments after the gift's story. Optional: a gift with no media renders
 * exactly as before. Items without a resolved address (not yet resolved, revoked, expired) show an honest "isn't available" state.
 */
export function PersonalMedia({ templateId, content }: { templateId: TemplateId; content: GiftContent }) {
  const items = (content.media ?? []).filter((m) => m.kind === "video"); // legacy audio attachments are never shown or played
  if (!items.length) return null;
  const groups = chaptersFor(templateId).map((c) => ({ c, items: items.filter((m) => m.chapter === c.id) })).filter((g) => g.items.length);
  if (!groups.length) return null;
  return (
    <section aria-label="Personal messages" data-testid="personal-media-section" className="relative z-10 mx-auto w-full max-w-3xl space-y-8 px-4 py-14 sm:px-6">
      {groups.map(({ c, items: list }) => (
        <div key={c.id}>
          <h2 className="text-2xl font-medium text-midnight">{c.label}</h2>
          <div className="mt-4 space-y-4">{list.map((m) => <MediaPlayer key={m.id} kind={m.kind} src={m.src} poster={m.posterSrc} title={m.title} durationSeconds={m.durationSeconds} />)}</div>
        </div>
      ))}
    </section>
  );
}
