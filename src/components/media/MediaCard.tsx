"use client";
import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { formatBytes, formatDuration } from "@/lib/media/limits";
import type { MediaAsset } from "@/lib/cloud/library";

const KIND_LABEL = { image: "Image", video: "Video", audio: "Audio (not used)" } as const;

/** One library item: lazy preview (never autoplays), name, size, where it is used. Actions are optional so the picker can reuse the card. */
export function MediaPreview({ a, url }: { a: MediaAsset; url?: string }) {
  if (a.status !== "ready") return <div className="grid aspect-video place-items-center bg-lavender/30 text-sm text-charcoal/75" role="status">Not finished uploading</div>;
  if (!url) return <div className="grid aspect-video place-items-center bg-lavender/30 text-sm text-charcoal/75">Preview unavailable</div>;
  if (a.kind === "image") {
    // eslint-disable-next-line @next/next/no-img-element -- private signed URL; next/image would proxy and cache the private object
    return <img src={url} alt={a.name} loading="lazy" decoding="async" className="aspect-video w-full bg-lavender/20 object-cover" />;
  }
  if (a.kind === "video") return <video src={url} preload="none" controls playsInline controlsList="nodownload" aria-label={`Preview of ${a.name}`} className="aspect-video w-full bg-midnight object-contain" />;
  // V6.0.1: audio uploaded before the launch is kept private and never played; it can only be deleted.
  return <div className="grid aspect-video place-items-center bg-lavender/30 p-3 text-center text-sm text-charcoal/75" data-testid="legacy-audio">Audio isn&apos;t supported any more. This file is kept private and is not used in any gift. You can delete it.</div>;
}

export function MediaCard({ a, url, usedIn, published, onRename, onDelete, onReplace, onPick, view = "grid", canDownload = false }: {
  view?: "grid" | "list"; canDownload?: boolean;
  a: MediaAsset; url?: string; usedIn?: { id: string; name: string }[]; published?: boolean;
  onRename?: (name: string) => void; onDelete?: () => void; onReplace?: (f: File) => void; onPick?: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(a.name);
  const [dlErr, setDlErr] = useState("");
  const n = usedIn?.length ?? 0;
  const list = view === "list";
  /** The link is a short-lived signed URL that belongs to this signed-in customer; it is fetched once and saved, never shown or shared. */
  const download = async () => {
    setDlErr("");
    try {
      if (!url) throw new Error("x");
      const r = await fetch(url); if (!r.ok) throw new Error("x");
      const b = await r.blob(); const o = URL.createObjectURL(b);
      const el = document.createElement("a"); el.href = o; el.download = a.name; document.body.appendChild(el); el.click(); el.remove();
      setTimeout(() => URL.revokeObjectURL(o), 4000);
    } catch { setDlErr("Couldn't download that file. Refresh the page and try again."); }
  };
  return (
    <li data-testid="media-card" data-kind={a.kind} data-view={view} className={`flex overflow-hidden rounded-3xl border border-plum/15 bg-white shadow-soft ${list ? "flex-col sm:flex-row" : "flex-col"}`}>
      <div className={list ? "sm:w-56 sm:shrink-0" : ""}><MediaPreview a={a} url={url} /></div>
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
          {canDownload && a.status === "ready" && url && <button type="button" data-testid="media-download" className="inline-flex min-h-11 items-center gap-1 underline-offset-4 hover:underline" onClick={() => void download()}><Icon name="download" className="h-4 w-4" />Download</button>}
          {onReplace && (
            <label className="inline-flex min-h-11 cursor-pointer items-center underline-offset-4 hover:underline">Replace file
              <input type="file" className="sr-only" aria-label={`Replace file for ${a.name}`} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onReplace(f); }} />
            </label>
          )}
          {onDelete && <button type="button" className="min-h-11 text-[#9b2c3f] underline-offset-4 hover:underline" onClick={onDelete}>Delete</button>}
        </div>
        {dlErr && <p role="alert" className="text-xs text-[#9b2c3f]">{dlErr}</p>}
      </div>
    </li>
  );
}
