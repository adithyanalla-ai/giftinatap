"use client";
import { useState } from "react";
import { formatBytes, formatDuration } from "@/lib/media/limits";
import type { MediaAsset } from "@/lib/cloud/library";

const KIND_LABEL = { image: "Image", video: "Video", audio: "Audio" } as const;

/** One library item: lazy preview (never autoplays), name, size, where it is used. Actions are optional so the picker can reuse the card. */
export function MediaPreview({ a, url }: { a: MediaAsset; url?: string }) {
  if (a.status !== "ready") return <div className="grid aspect-video place-items-center bg-lavender/30 text-sm text-charcoal/75" role="status">Not finished uploading</div>;
  if (!url) return <div className="grid aspect-video place-items-center bg-lavender/30 text-sm text-charcoal/75">Preview unavailable</div>;
  if (a.kind === "image") {
    // eslint-disable-next-line @next/next/no-img-element -- private signed URL; next/image would proxy and cache the private object
    return <img src={url} alt={a.name} loading="lazy" decoding="async" className="aspect-video w-full bg-lavender/20 object-cover" />;
  }
  if (a.kind === "video") return <video src={url} preload="none" controls playsInline controlsList="nodownload" aria-label={`Preview of ${a.name}`} className="aspect-video w-full bg-midnight object-contain" />;
  return <div className="grid aspect-video place-items-center bg-lavender/30 p-3"><audio src={url} preload="none" controls aria-label={`Preview of ${a.name}`} className="w-full" /></div>;
}

export function MediaCard({ a, url, usedIn, published, onRename, onDelete, onReplace, onPick }: {
  a: MediaAsset; url?: string; usedIn?: { id: string; name: string }[]; published?: boolean;
  onRename?: (name: string) => void; onDelete?: () => void; onReplace?: (f: File) => void; onPick?: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(a.name);
  const n = usedIn?.length ?? 0;
  return (
    <li data-testid="media-card" data-kind={a.kind} className="flex flex-col overflow-hidden rounded-3xl border border-plum/15 bg-white shadow-soft">
      <MediaPreview a={a} url={url} />
      <div className="flex flex-1 flex-col p-4">
        {editing ? (
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setEditing(false); if (val.trim() && val.trim() !== a.name) onRename?.(val.trim()); }}>
            <label className="sr-only" htmlFor={`mn-${a.id}`}>Name</label>
            <input id={`mn-${a.id}`} autoFocus value={val} maxLength={120} onChange={(e) => setVal(e.target.value)} className="h-11 min-w-0 flex-1 rounded-xl border border-plum/25 px-3 text-base" />
            <button className="btn btn-primary !min-h-11 !px-4 !py-1 text-sm">Save</button>
          </form>
        ) : <h3 className="truncate text-base font-medium text-midnight" title={a.name}>{a.name}</h3>}
        <p className="mt-1 text-xs text-charcoal/75">{KIND_LABEL[a.kind]}{a.source === "recording" ? " · recording" : a.source === "capture" ? " · photo booth" : ""} · {formatBytes(a.bytes)}{a.durationSeconds ? ` · ${formatDuration(a.durationSeconds)}` : ""} · added {new Date(a.createdAt).toLocaleDateString()}</p>
        {onPick === undefined && (
          <p className="mt-1 text-xs text-charcoal/75">{n === 0 ? "Not used in any gift" : `Used in ${n} gift${n === 1 ? "" : "s"}: ${usedIn!.slice(0, 3).map((g) => g.name).join(", ")}${n > 3 ? "…" : ""}${published ? " (published)" : ""}`}</p>
        )}
        <div className="mt-3 flex flex-wrap gap-x-4 text-sm text-plum">
          {onPick && <button type="button" disabled={a.status !== "ready"} onClick={onPick} className="btn btn-primary !min-h-11 !px-4 !py-1.5 text-sm">Use this</button>}
          {onRename && <button type="button" className="min-h-11 underline-offset-4 hover:underline" onClick={() => { setVal(a.name); setEditing(true); }}>Rename</button>}
          {onReplace && (
            <label className="inline-flex min-h-11 cursor-pointer items-center underline-offset-4 hover:underline">Replace file
              <input type="file" className="sr-only" aria-label={`Replace file for ${a.name}`} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onReplace(f); }} />
            </label>
          )}
          {onDelete && <button type="button" className="min-h-11 text-[#9b2c3f] underline-offset-4 hover:underline" onClick={onDelete}>Delete</button>}
        </div>
      </div>
    </li>
  );
}
