"use client";
import { useState } from "react";
import { MediaPicker } from "@/components/media/MediaPicker";
import { ATTACH_MESSAGES, canAttach, chaptersFor, MAX_MEDIA_PER_GIFT, type MediaAttachment } from "@/lib/media/chapters";
import { formatDuration } from "@/lib/media/limits";
import type { MediaAsset } from "@/lib/cloud/library";
import type { TemplateId } from "@/lib/templates/types";

interface Props {
  templateId: TemplateId;
  media: MediaAttachment[];
  display: MediaAttachment[];
  onChange: (next: MediaAttachment[]) => void;
}

/**
 * Optional personal video and voice messages for the places a template offers. Nothing here is required; a gift without any of this is
 * complete. Each place only accepts the kinds of media it supports, and the choice is made from My Media (existing or newly added).
 */
export function MediaAttachPanel({ templateId, media, display, onChange }: Props) {
  const chapters = chaptersFor(templateId);
  const [chapter, setChapter] = useState<string | null>(null);
  const [posterFor, setPosterFor] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const active = chapters.find((c) => c.id === chapter);
  if (!chapters.length) return null;

  const pick = (a: MediaAsset) => {
    if (!active || a.kind === "image") return;
    const p = canAttach(templateId, media, { chapter: active.id, kind: a.kind, assetId: a.id });
    if (p) { setMsg(ATTACH_MESSAGES[p]); return; }
    setMsg("");
    onChange([...media, { id: crypto.randomUUID(), assetId: a.id, kind: a.kind, chapter: active.id, title: a.name.replace(/\.[a-z0-9]+$/i, "").slice(0, 80) }]);
    setChapter(null);
  };
  const setPoster = (a: MediaAsset) => { if (!posterFor || a.kind !== "image") return; onChange(media.map((m) => (m.id === posterFor ? { ...m, posterAssetId: a.id } : m))); setPosterFor(null); };

  return (
    <fieldset className="mt-8" data-testid="media-attach">
      <legend className="mb-1 text-sm font-medium text-midnight">Videos and voice messages (optional)</legend>
      <p className="mb-3 text-xs text-charcoal/75">Add your own video or voice. It only plays when the person opens it, and it is never required. Up to {MAX_MEDIA_PER_GIFT} items per gift. Choose from My Media or add a new one.</p>
      {chapters.map((c) => {
        const items = media.filter((m) => m.chapter === c.id);
        return (
          <div key={c.id} className="mb-4 rounded-2xl border border-plum/15 bg-white p-3">
            <p className="text-sm font-medium">{c.label}</p>
            <p className="text-xs text-charcoal/75">{c.hint}</p>
            <ul className="mt-2 space-y-2">
              {items.map((m) => {
                const shown = display.find((d) => d.id === m.id);
                return (
                  <li key={m.id} className="rounded-xl bg-lavender/20 p-2 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span aria-hidden>{m.kind === "video" ? "🎬" : "🎙"}</span>
                      <input aria-label={`Title for ${m.kind}`} value={m.title} maxLength={80} onChange={(e) => onChange(media.map((x) => (x.id === m.id ? { ...x, title: e.target.value } : x)))} className="h-10 min-w-0 flex-1 rounded-lg border border-plum/20 px-2 text-sm" />
                      {shown?.durationSeconds ? <span className="text-xs text-charcoal/75">{formatDuration(shown.durationSeconds)}</span> : null}
                      <button type="button" onClick={() => onChange(media.filter((x) => x.id !== m.id))} className="min-h-10 px-2 text-plum underline-offset-4 hover:underline">Remove</button>
                    </div>
                    {!shown?.src && <p className="mt-1 text-xs text-[#9b2c3f]">This item isn&apos;t available right now. It may have been deleted from My Media.</p>}
                    {m.kind === "video" && (
                      <p className="mt-1 text-xs">
                        <button type="button" onClick={() => setPosterFor(m.id)} className="text-plum underline-offset-4 hover:underline">{m.posterAssetId ? "Change cover image" : "Add a cover image (optional)"}</button>
                        {m.posterAssetId && <> · <button type="button" onClick={() => onChange(media.map((x) => (x.id === m.id ? { ...x, posterAssetId: undefined } : x)))} className="text-plum underline-offset-4 hover:underline">Remove cover</button></>}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
            <button type="button" onClick={() => { setMsg(""); setChapter(c.id); }} className="btn btn-ghost mt-2 !min-h-10 !px-4 !py-1.5 text-sm">{items.length ? "Add another" : c.kinds.includes("video") ? "Add video or voice" : "Add voice message"}</button>
          </div>
        );
      })}
      {msg && <p role="alert" className="text-sm text-[#9b2c3f]">{msg}</p>}
      {active && <MediaPicker open kinds={active.kinds} title={`Choose for: ${active.label}`} onPick={pick} onClose={() => setChapter(null)} />}
      {posterFor && <MediaPicker open kinds={["image"]} title="Choose a cover image" onPick={setPoster} onClose={() => setPosterFor(null)} />}
    </fieldset>
  );
}
