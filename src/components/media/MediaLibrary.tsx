"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Notice } from "@/components/shell/AppShell";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/gifts/MyGifts";
import { ALL_ACCEPT, KIND_LIMITS, formatBytes, type MediaKind } from "@/lib/media/limits";
import type { MediaAsset } from "@/lib/cloud/library";
import { Icon } from "@/components/ui/Icon";
import { MediaCard } from "./MediaCard";
import { VoiceRecorder } from "./VoiceRecorder";
import { useMediaLibrary } from "./useMediaLibrary";
import { brand } from "@/lib/brand";

type Filter = "all" | MediaKind;
type Sort = "new" | "old" | "name" | "big";
const FILTERS: { id: Filter; label: string }[] = [{ id: "all", label: "All" }, { id: "image", label: "Images" }, { id: "video", label: "Videos" }, { id: "audio", label: "Audio" }];

/** My Media: the customer's private library. Everything shown is read through their own session; nothing here can see another account's media. */
export function MediaLibrary() {
  const L = useMediaLibrary();
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("new");
  const [q, setQ] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [del, setDel] = useState<MediaAsset | null>(null);
  const [drag, setDrag] = useState(false);
  const [saving, setSaving] = useState(false);

  const shown = useMemo(() => {
    const list = L.assets.filter((a) => (filter === "all" || a.kind === filter) && (!q.trim() || a.name.toLowerCase().includes(q.trim().toLowerCase())));
    const by: Record<Sort, (x: MediaAsset, y: MediaAsset) => number> = { new: (x, y) => y.createdAt.localeCompare(x.createdAt), old: (x, y) => x.createdAt.localeCompare(y.createdAt), name: (x, y) => x.name.localeCompare(y.name), big: (x, y) => y.bytes - x.bytes };
    return [...list].sort(by[sort]);
  }, [L.assets, filter, sort, q]);

  if (L.state === "off") return <Notice title="My Media isn't switched on yet">Your personal media library will be available after launch setup. Photographs you add inside the studio stay on this device until then.</Notice>;
  if (L.state === "out") return <EmptyState title="Sign in to use My Media" body="Your media is private to your account." action={{ href: "/account/sign-in?next=/account/media", label: "Sign in" }} />;
  if (L.state === "loading") return <div className="h-40 animate-pulse rounded-3xl bg-lavender/30" aria-busy aria-label="Loading My Media" />;
  if (L.state === "error") return <Notice title="Couldn't load My Media">{L.msg} <button type="button" className="text-plum underline" onClick={() => void L.reload()}>Try again</button></Notice>;

  const u = L.usage;
  const pct = u ? Math.min(100, Math.round((u.used / Math.max(1, u.quota)) * 100)) : 0;
  const onFiles = (fl: FileList | File[] | null) => { const f = fl ? Array.from(fl) : []; if (f.length) void L.upload(f); };

  return (
    <div>
      {u && (
        <section aria-label="Storage" className="rounded-3xl border border-plum/15 bg-white p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-medium text-midnight">Storage</h2>
            <p className="text-sm text-charcoal/80" data-testid="usage-text">{formatBytes(u.used)} of {formatBytes(u.quota)} used · {u.assets} of {u.maxAssets} items</p>
          </div>
          <div role="progressbar" aria-label="Storage used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="mt-3 h-2.5 overflow-hidden rounded-full bg-lavender/50"><div className={`h-full ${pct >= 90 ? "bg-[#9b2c3f]" : "bg-plum"}`} style={{ width: `${pct}%` }} /></div>
          <p className="mt-2 text-xs text-charcoal/75">Library {formatBytes(u.libraryBytes)}{u.giftPhotoBytes ? ` · photos stored inside gifts ${formatBytes(u.giftPhotoBytes)} (these count too)` : ""}. Your limit can differ from other accounts and may change; storage is not unlimited.</p>
        </section>
      )}

      <section aria-label="Add media" className="mt-5">
        <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); onFiles(e.dataTransfer.files); }}
          className={`rounded-3xl border-2 border-dashed p-6 text-center ${drag ? "border-plum bg-lavender/40" : "border-plum/25 bg-white/60"}`}>
          <label className="btn btn-primary inline-flex cursor-pointer">Upload images, videos or audio
            <input type="file" multiple accept={ALL_ACCEPT} className="sr-only" aria-label="Upload media" onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
          </label>
          <p className="mt-3 text-xs text-charcoal/75">or drop files here · {KIND_LIMITS.image.label} · {KIND_LIMITS.video.label} · MP3, M4A or WAV up to 10 MB</p>
          <p className="mx-auto mt-2 max-w-xl text-xs text-charcoal/75">Add only photos, video and audio you own or are licensed to use. {brand.brandName} does not supply music. Files are private to your account until you publish a gift that includes them.</p>
        </div>
        <div className="mt-4"><VoiceRecorder busy={saving} onSave={async (b, s) => { setSaving(true); try { await L.upload([b], { name: `Voice message ${new Date().toLocaleDateString()}`, source: "recording", durationSeconds: s }); } finally { setSaving(false); } }} /></div>
        {L.queue.length > 0 && (
          <ul className="mt-4 space-y-2" aria-label="Uploads" data-testid="upload-queue">
            {L.queue.map((i) => (
              <li key={i.key} className="rounded-2xl border border-plum/15 bg-white p-3 text-sm">
                <div className="flex items-center justify-between gap-3"><span className="truncate">{i.name}</span><span className={i.status === "error" ? "text-[#9b2c3f]" : "text-charcoal/75"}>{i.status === "uploading" ? `${Math.round(i.progress * 100)}%` : i.status === "verifying" ? "Checking…" : i.status === "done" ? "Added" : "Failed"}</span></div>
                {i.status !== "done" && i.status !== "error" && <div role="progressbar" aria-label={`Uploading ${i.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(i.progress * 100)} className="mt-2 h-1.5 overflow-hidden rounded-full bg-lavender/50"><div className="h-full bg-plum transition-all" style={{ width: `${Math.round(i.progress * 100)}%` }} /></div>}
                {i.status === "error" && <p role="alert" className="mt-1 text-[#9b2c3f]">{i.error} <button type="button" className="underline" onClick={() => L.dismiss(i.key)}>Dismiss</button></p>}
                {i.status === "done" && <button type="button" className="mt-1 text-xs text-plum underline" onClick={() => L.dismiss(i.key)}>Dismiss</button>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Your media" className="mt-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div role="tablist" aria-label="Filter by type" className="flex gap-1 overflow-x-auto">
            {FILTERS.map((f) => <button key={f.id} role="tab" aria-selected={filter === f.id} onClick={() => setFilter(f.id)} className={`min-h-11 shrink-0 rounded-full px-4 text-sm ${filter === f.id ? "bg-lavender/60 font-medium text-plum" : "text-charcoal/75 hover:bg-lavender/30"}`}>{f.label}{f.id !== "all" ? ` (${L.assets.filter((a) => a.kind === f.id).length})` : ` (${L.assets.length})`}</button>)}
          </div>
          <div className="flex flex-wrap gap-2 text-sm">
            <label className="sr-only" htmlFor="media-search">Search your media</label>
            <input id="media-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" className="h-11 rounded-xl border border-plum/25 px-3 text-base" />
            <label className="sr-only" htmlFor="media-sort">Sort</label>
            <div role="group" aria-label="View" className="inline-flex overflow-hidden rounded-xl border border-plum/25 bg-white">
              {(["grid", "list"] as const).map((v) => <button key={v} type="button" data-testid={`view-${v}`} aria-pressed={view === v} aria-label={v === "grid" ? "Grid view" : "List view"} onClick={() => setView(v)} className={`inline-flex h-11 w-11 items-center justify-center ${view === v ? "bg-lavender/60 text-plum" : "text-charcoal/70"}`}><Icon name={v} className="h-5 w-5" /></button>)}
            </div>
            <select id="media-sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-11 rounded-xl border border-plum/25 bg-white px-3 text-base">
              <option value="new">Newest first</option><option value="old">Oldest first</option><option value="name">Name A to Z</option><option value="big">Largest first</option>
            </select>
          </div>
        </div>
        <p role="status" className="mt-2 min-h-5 text-sm text-plum">{L.msg}</p>
        {L.assets.length === 0 ? (
          <div className="mt-2"><EmptyState title="Your library is empty" body="Upload a photo, a short video or a voice message once, then reuse it in any of your gifts." /></div>
        ) : shown.length === 0 ? <p className="mt-3 rounded-2xl border border-dashed border-plum/25 bg-white/60 p-5 text-sm text-charcoal/80">Nothing matches that filter.</p> : (
          <ul className={view === "grid" ? "mt-2 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" : "mt-2 space-y-3"} aria-label="Media items">
            {shown.map((a) => <MediaCard key={a.id} view={view} canDownload a={a} url={L.urls[a.path]} usedIn={L.inUse[a.id]?.gifts} published={L.inUse[a.id]?.published}
              onRename={(n) => void L.rename(a.id, n)} onDelete={() => setDel(a)} onReplace={(f) => void L.replace(a, f)} />)}
          </ul>
        )}
        <p className="mt-6 text-xs text-charcoal/75">Deleting media that is part of a published gift isn&apos;t possible until you <Link href="/gifts?tab=published" className="text-plum underline">unpublish that gift</Link>. Published gifts only ever show the media you included when you published.</p>
      </section>

      <ConfirmDialog open={!!del} title="Delete this from My Media?" body={`“${del?.name ?? ""}” will be permanently removed from your account. If a gift still uses it you'll be told to remove it there first. This cannot be undone.`} confirmLabel="Delete" danger
        onCancel={() => setDel(null)} onConfirm={() => { const a = del; setDel(null); if (a) void L.remove(a.id); }} />
    </div>
  );
}
