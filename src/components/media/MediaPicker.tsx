"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ALL_ACCEPT, KIND_LIMITS, type MediaKind } from "@/lib/media/limits";
import type { MediaAsset } from "@/lib/cloud/library";
import { MediaCard } from "./MediaCard";
import { VoiceRecorder } from "./VoiceRecorder";
import { useMediaLibrary } from "./useMediaLibrary";

/**
 * Choose existing media or add new media without leaving the studio. `kinds` limits what can be chosen, so an unsupported type can never
 * be picked for an incompatible field; only READY items are selectable.
 */
export function MediaPicker({ open, kinds, title, onPick, onClose }: { open: boolean; kinds: readonly MediaKind[]; title: string; onPick: (a: MediaAsset) => void; onClose: () => void }) {
  const L = useMediaLibrary();
  const ref = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  const accept = kinds.map((k) => KIND_LIMITS[k].accept).join(",") || ALL_ACCEPT;
  const list = useMemo(() => L.assets.filter((a) => kinds.includes(a.kind) && a.status === "ready" && (!q.trim() || a.name.toLowerCase().includes(q.trim().toLowerCase()))), [L.assets, kinds, q]);
  const add = async (files: File[] | Blob[], o: Parameters<typeof L.upload>[1] = {}) => { const a = await L.upload(files, o); if (a[0]) onPick(a[0]); };
  return (
    <dialog ref={ref} aria-labelledby="mp-t" onCancel={(e) => { e.preventDefault(); onClose(); }} className="m-auto max-h-[90vh] w-[min(94vw,56rem)] overflow-y-auto rounded-3xl bg-ivory p-5 text-midnight shadow-object backdrop:bg-midnight/60 sm:p-6">
      <div className="flex items-start justify-between gap-3"><h2 id="mp-t" className="text-xl font-medium">{title}</h2><button type="button" onClick={onClose} className="btn btn-ghost !min-h-11 !px-4 !py-1.5 text-sm">Close</button></div>
      {L.state === "off" && <p className="mt-3 text-sm text-charcoal/80">My Media isn&apos;t switched on yet.</p>}
      {L.state === "out" && <p className="mt-3 text-sm text-charcoal/80">Sign in to choose from, or add to, your media library.</p>}
      {L.state === "loading" && <div className="mt-3 h-24 animate-pulse rounded-2xl bg-lavender/30" aria-busy />}
      {L.state === "error" && <p role="alert" className="mt-3 text-sm text-charcoal/80">{L.msg}</p>}
      {L.state === "ready" && (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <label className="btn btn-primary inline-flex cursor-pointer !min-h-11 !px-4 !py-1.5 text-sm">Upload new
              <input type="file" accept={accept} className="sr-only" aria-label="Upload new media" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void add([f]); }} />
            </label>
            <label className="sr-only" htmlFor="mp-q">Search</label>
            <input id="mp-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" className="h-11 rounded-xl border border-plum/25 px-3 text-base" />
          </div>
          {kinds.includes("audio") && <div className="mt-4"><VoiceRecorder busy={saving} onSave={async (b, s) => { setSaving(true); try { await add([b], { name: `Voice message ${new Date().toLocaleDateString()}`, source: "recording", durationSeconds: s }); } finally { setSaving(false); } }} /></div>}
          {L.queue.filter((i) => i.status === "error").map((i) => <p key={i.key} role="alert" className="mt-2 text-sm text-[#9b2c3f]">{i.name}: {i.error}</p>)}
          {L.queue.some((i) => i.status === "uploading" || i.status === "verifying") && <p role="status" className="mt-2 text-sm text-charcoal/80">Uploading…</p>}
          {list.length === 0 ? <p className="mt-4 text-sm text-charcoal/80">Nothing suitable in your library yet. Upload something above.</p> : (
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Choose from My Media">{list.map((a) => <MediaCard key={a.id} a={a} url={L.urls[a.path]} onPick={() => onPick(a)} />)}</ul>
          )}
        </>
      )}
    </dialog>
  );
}
