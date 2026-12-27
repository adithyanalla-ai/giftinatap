"use client";
import { ViewerReady } from "@/components/account/AccountProvider";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCloudSync } from "./useCloudSync";
import { CloudBar } from "./CloudBar";
import { AccountMenu } from "@/components/account/AccountMenu";
import { useAccount } from "@/components/account/AccountProvider";
import { MediaAttachPanel } from "./MediaAttachPanel";
import { MediaPicker } from "@/components/media/MediaPicker";
import { useResolvedMedia } from "@/components/media/useResolvedMedia";
import { libraryDeps } from "@/lib/cloud/client";
import { uploadAsset, type MediaAsset } from "@/lib/cloud/library";
import { validateAttachments } from "@/lib/media/chapters";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Wordmark } from "@/components/ui/Wordmark";
import { getPackDraft, linkPackSlot } from "@/lib/storage/packs";
import { ownPhotos, validateContent } from "@/lib/gifts/validate";
import { ACCENTS, cloneSample, readField, restoreSamples, writeField } from "@/lib/templates/registry";
import {
  PHOTO_RULES,
  createDraft,
  deleteDraft,
  deletePhoto,
  duplicateDraft,
  getDraft,
  claimDraft,
  hydratePhotos,
  latestDraftFor,
  putPhoto,
  renameDraft,
  saveDraftContent,
  validatePhotoFile,
} from "@/lib/storage/drafts";
import { originLabel } from "@/lib/storage/photo-store";
import type { AccentId, FieldDef, GiftContent, PhotoSlot, TemplateMeta } from "@/lib/templates/types";

type Tab = "edit" | "preview";
type Device = "mobile" | "desktop";
type Group = "details" | "messages" | "experience";
type StepId = Group | "photos" | "style" | "review";
type Save = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; at: number } | { kind: "error"; text: string };

const groupOf = (f: FieldDef): Group => {
  if (["recipientName", "senderName", "eventDate", "eventTime", "location", "extras.title", "extras.greeting"].includes(f.key)) return "details";
  if (f.kind === "textarea" || f.key === "message") return "messages";
  return "experience";
};
const STEP_LABEL: Record<StepId, string> = { details: "Details", messages: "Messages", photos: "Photographs", experience: "This experience", style: "Style and music", review: "Preview and publish" };

function EditorInner({ meta }: { meta: TemplateMeta }) {
  const router = useRouter();
  const params = useSearchParams();
  const packRef = params.get("pack");
  const slotParam = params.get("slot");
  const packSlot = slotParam !== null && /^[012]$/.test(slotParam) ? Number(slotParam) : null;
  const packQs = packRef && packSlot !== null ? `&pack=${encodeURIComponent(packRef)}&slot=${packSlot}` : "";
  const [backPack, setBackPack] = useState<string | null>(null);
  useEffect(() => { const pd = packRef ? getPackDraft(packRef) : null; setBackPack(pd ? `/create/pack/${pd.packId}?p=${pd.id}` : null); }, [packRef]);
  const [content, setContent] = useState<GiftContent>(() => restoreSamples(meta, cloneSample(meta)));
  const [loaded, setLoaded] = useState(false);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [photoErr, setPhotoErr] = useState<Record<string, string>>({});
  const [save, setSave] = useState<Save>({ kind: "idle" });
  const [dirty, setDirty] = useState(false);
  const [restored, setRestored] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("edit");
  const [device, setDevice] = useState<Device>("mobile");
  const [replayKey, setReplayKey] = useState(0);
  const [dialog, setDialog] = useState<null | "reset" | "delete">(null);
  const [step, setStep] = useState(0);
  const [drag, setDrag] = useState(false);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [removed, setRemoved] = useState<{ idx: number; slot: PhotoSlot } | null>(null);
  const [photoMsg, setPhotoMsg] = useState("");
  const urls = useRef<string[]>([]);
  const iframe = useRef<HTMLIFrameElement>(null);
  const frameReady = useRef(false);
  const [wrapEl, setWrapEl] = useState<HTMLDivElement | null>(null);
  // Height-aware preview geometry: sized from the space really available, never from a fixed phone height.
  // Mobile = a phone-width viewport that fills the region (scaled down only if too narrow).
  // Desktop = a real desktop-width layout that uses the region width (scaled down only below 1024px).
  const [geo, setGeo] = useState({ fw: 390, fh: 700, scale: 1 });
  const [previewSound, setPreviewSound] = useState<"off" | "on" | "blocked" | "unsupported">("off");
  const hdrRo = useRef<ResizeObserver | null>(null);
  // Publishes the sticky header height as --studio-hdr so the workspace below can be exactly viewport-tall.
  const hdr = useCallback((el: HTMLElement | null) => {
    hdrRo.current?.disconnect(); hdrRo.current = null;
    if (!el) { document.documentElement.style.removeProperty("--studio-hdr"); return; }
    const set = () => document.documentElement.style.setProperty("--studio-hdr", `${el.offsetHeight}px`);
    hdrRo.current = new ResizeObserver(set); hdrRo.current.observe(el); set();
  }, []);
  const idRef = useRef<string | null>(null);
  const contentRef = useRef(content);
  const persistRef = useRef<(() => boolean) | null>(null);
  contentRef.current = content;
  const draftIdRef = useRef(draftId);
  draftIdRef.current = draftId;

  const steps = useMemo(() => {
    const groups = new Set(meta.fields.map(groupOf));
    const s: StepId[] = [];
    if (groups.has("details")) s.push("details");
    if (groups.has("messages")) s.push("messages");
    if (meta.photoSlots > 0) s.push("photos");
    if (groups.has("experience")) s.push("experience");
    if (meta.supportsAccent || meta.supportsMusic) s.push("style");
    s.push("review");
    return s;
  }, [meta]);
  const cur = steps[Math.min(step, steps.length - 1)]!;

  /* Load: ?d=<id> opens that draft; otherwise resume the newest draft of this template; otherwise start from the sample. */
  useEffect(() => {
    let live = true;
    const want = params.get("d");
    const fresh = params.get("new") === "1";
    const d = want ? getDraft(want) : fresh ? null : (() => { const m = latestDraftFor(meta.id); return m ? getDraft(m.id) : null; })();
    if (!d || d.meta.templateId !== meta.id) { setLoaded(true); return; }
    idRef.current = d.meta.id; setDraftId(d.meta.id); setName(d.meta.name);
    if (d.claimable) { setClaimId(d.meta.id); holdCloud(true); }
    if (!want) window.history.replaceState(null, "", `?d=${d.meta.id}${packQs}`);
    hydratePhotos(d.meta.id, d.content).then((r) => {
      if (!live) return r.revoke();
      urls.current.push(...r.content.photos.flatMap((p) => (p.src ? [p.src] : [])));
      setContent(restoreSamples(meta, r.content));
      setRestored(`Draft restored from this device (saved ${new Date(d.updatedAt).toLocaleString()}).`);
      setLoaded(true);
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta.id]);

  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  /* Switching workspace (customer/administrator) must never cost anyone their work: save right away when the switch starts. */
  useEffect(() => {
    const h = () => { if (contentRef.current) persistRef.current?.(); };
    window.addEventListener("giat:before-workspace-switch", h);
    return () => window.removeEventListener("giat:before-workspace-switch", h);
  }, []);

  /** Creates the draft on first need and keeps the address bar pointing at it. */
  const ensureDraft = useCallback((c: GiftContent): string | null => {
    if (idRef.current) return idRef.current;
    const id = createDraft(meta.id, c, name || undefined);
    if (!id) return null;
    idRef.current = id; setDraftId(id);
    if (!name) setName(getDraft(id)?.meta.name ?? "");
    if (packRef && packSlot !== null) linkPackSlot(packRef, packSlot, id);
    window.history.replaceState(null, "", `?d=${id}${packQs}`);
    return id;
  }, [meta.id, name, packRef, packSlot, packQs]);

  const cloud = useCloudSync();
  const { schedule: scheduleCloud, hold: holdCloud } = cloud;
  const { status: acctStatus } = useAccount();
  /** Set when a signed-in customer opens a draft that was made as a guest on this device: nothing goes to the account until they say so. */
  const [claimId, setClaimId] = useState<string | null>(null);
  const persist = useCallback(() => {
    const c = contentRef.current;
    const id = ensureDraft(c);
    if (!id) { setSave({ kind: "error", text: "Your browser blocked saving. Check that site storage is enabled." }); return false; }
    const r = saveDraftContent(id, c);
    if (r === "ok") { setSave({ kind: "saved", at: Date.now() }); setDirty(false); scheduleCloud(id); return true; }
    setSave({ kind: "error", text: r === "quota" ? "This device is out of storage space, so the draft could not be saved. Remove a photo or free some space." : "Your browser blocked saving." });
    return false;
  }, [ensureDraft, scheduleCloud]);

  persistRef.current = persist;

  /* Autosave shortly after the last change. */
  useEffect(() => {
    if (!dirty) return;
    setSave({ kind: "saving" });
    const t = window.setTimeout(() => { persist(); }, 1200);
    return () => window.clearTimeout(t);
  }, [content, dirty, persist]);

  /* Live preview plumbing. */
  const { display } = useResolvedMedia(content);
  const push = useCallback(() => { iframe.current?.contentWindow?.postMessage({ type: "giat:content", content: display }, window.location.origin); }, [display]);
  useEffect(() => { if (frameReady.current) push(); }, [push]);
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      if (e.data?.type === "giat:ready") { frameReady.current = true; push(); }
      if (e.data?.type === "giat:photobooth-save" && e.data.blob instanceof Blob) {
        // The photobooth in the preview asked to save a photo into THIS gift (explicit "Save to My Gift" press).
        const { id, blob, caption } = e.data as { id: string; blob: Blob; caption: string };
        const photos = contentRef.current.photos;
        const free = photos.findIndex((p) => !p.src || p.src === p.sampleSrc);
        const slot = free >= 0 ? free : photos.length - 1;
        const reply = (extra: object) => iframe.current?.contentWindow?.postMessage({ type: "giat:photobooth-saved", id, ...extra }, window.location.origin);
        if (slot < 0) return reply({ error: "This gift has no photo spots." });
        const file = new File([blob], "photobooth.jpg", { type: "image/jpeg" });
        // Only on the creator's explicit opt-in, and only the photo they pressed "Save" on. Nothing is uploaded automatically.
        const d = boothRef.current ? libraryDeps() : null;
        if (d) void uploadAsset(d, file, { name: `Photo booth ${new Date().toLocaleDateString()}`, source: "capture" }).catch(() => {});
        void addFileToSlot(slot, file, caption || "Just now, together").then((ok) => reply(ok ? { slot, replaced: free < 0 } : { error: "That photo could not be saved on this device." }));
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [push]);
  useEffect(() => {
    const el = wrapEl; if (!el) return;
    const ro = new ResizeObserver(() => {
      const availW = Math.max(200, el.clientWidth - 24), availH = Math.max(240, el.clientHeight - 8);
      if (device === "mobile") {
        const border = 16, k = Math.min(1, availW / (390 + border), availH / 560);
        setGeo({ fw: 390, fh: Math.round(Math.min(860, availH / k) - border / k), scale: k });
      } else {
        const fw = Math.max(1024, availW), k = availW / fw;
        setGeo({ fw, fh: Math.round(availH / k), scale: k });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [device, tab, wrapEl]);
  useEffect(() => {
    const onState = (e: MessageEvent) => { if (e.origin === window.location.origin && e.data?.type === "giat:sound-state") setPreviewSound(e.data.status); };
    window.addEventListener("message", onState);
    return () => window.removeEventListener("message", onState);
  }, []);
  const toFrame = (m: object) => iframe.current?.contentWindow?.postMessage(m, window.location.origin);

  const [pickFor, setPickFor] = useState<number | null>(null);
  const [boothToLibrary, setBoothToLibrary] = useState(false);
  const boothRef = useRef(false); boothRef.current = boothToLibrary;
  const libraryOn = !!libraryDeps();
  const update = (next: GiftContent) => { contentRef.current = next; setContent(next); setDirty(true); };
  const onField = (f: FieldDef, v: string) => {
    const next = writeField(content, f.key, v);
    update(next);
    if (touched[f.key]) setErrors((e) => ({ ...e, [f.key]: validateContent(meta, next)[f.key] ?? "" }));
  };
  const blur = (f: FieldDef) => { setTouched((t) => ({ ...t, [f.key]: true })); setErrors((e) => ({ ...e, [f.key]: validateContent(meta, content)[f.key] ?? "" })); };

  /* ----- photos ----- */
  const addFileToSlot = async (idx: number, file: File, caption?: string): Promise<boolean> => {
    const slot = contentRef.current.photos[idx];
    if (!slot) return false;
    const bad = validatePhotoFile(file);
    if (bad) { setPhotoErr((p) => ({ ...p, [slot.id]: bad })); return false; }
    const id = ensureDraft(contentRef.current);
    if (!id) { setPhotoErr((p) => ({ ...p, [slot.id]: "Your browser blocked saving photos on this device." })); return false; }
    try {
      const blob = await putPhoto(id, slot.id, file);
      const url = URL.createObjectURL(blob);
      urls.current.push(url);
      setPhotoErr((p) => ({ ...p, [slot.id]: "" }));
      setContent((c) => { const n = { ...c, photos: c.photos.map((p, i) => (i === idx ? { ...p, src: url, assetId: undefined, noSample: false, ...(caption ? { caption } : {}) } : p)) }; contentRef.current = n; return n; });
      setDirty(true);
      void cloud.photoAdded(id, slot.id, blob);
      return true;
    } catch (e) {
      const quota = e instanceof DOMException && e.name === "QuotaExceededError";
      setPhotoErr((p) => ({ ...p, [slot.id]: quota ? "This device is out of storage space for photos." : "That image could not be read. Try a different file." }));
      return false;
    }
  };
  /** Several files at once fill the empty or sample slots in order, then replace from the top. */
  const addMany = async (files: FileList | File[]) => {
    const list = [...files];
    const order = contentRef.current.photos.map((p, i) => ({ p, i }));
    const free = order.filter(({ p }) => !p.src || p.src === p.sampleSrc).map(({ i }) => i);
    const rest = order.map(({ i }) => i).filter((i) => !free.includes(i));
    const targets = [...free, ...rest];
    for (let k = 0; k < Math.min(list.length, targets.length); k++) await addFileToSlot(targets[k]!, list[k]!);
  };
  /**
   * Removing a photo is undoable for a short time. The spot is emptied immediately, but the stored copy (and the cloud copy) are only deleted
   * once the undo window closes, so "Restore" brings back exactly what was there with nothing re-uploaded.
   */
  const pendingDelete = useRef<{ idx: number; slot: PhotoSlot; timer: number } | null>(null);
  const finaliseRemoval = useCallback(async () => {
    const p = pendingDelete.current; if (!p) return;
    pendingDelete.current = null; window.clearTimeout(p.timer); setRemoved(null);
    const id = draftIdRef.current;
    if (id && !p.slot.assetId) { await deletePhoto(id, p.slot.id).catch(() => {}); void cloud.photoRemoved(id, p.slot.id); }
  }, [cloud]);
  const removePhoto = async (idx: number) => {
    const slot = contentRef.current.photos[idx]; if (!slot) return;
    await finaliseRemoval();
    const snapshot = { ...slot };
    update({ ...contentRef.current, photos: contentRef.current.photos.map((p, i) => (i === idx ? { ...p, src: undefined, assetId: undefined, noSample: true } : p)) });
    const timer = window.setTimeout(() => { void finaliseRemoval(); }, 20000);
    pendingDelete.current = { idx, slot: snapshot, timer }; setRemoved({ idx, slot: snapshot });
    setPhotoMsg(`Photo ${idx + 1} removed. You can restore it for a few seconds.`);
  };
  const restorePhoto = () => {
    const p = pendingDelete.current; if (!p) return;
    window.clearTimeout(p.timer); pendingDelete.current = null; setRemoved(null);
    update({ ...contentRef.current, photos: contentRef.current.photos.map((s0) => (s0.id === p.slot.id ? { ...p.slot } : s0)) });
    setPhotoMsg(`Photo restored.`);
  };
  // Finalise a pending removal only when the editor closes. (The callback changes identity on re-renders, so it is read through a ref.)
  const finaliseRef = useRef(finaliseRemoval); finaliseRef.current = finaliseRemoval;
  useEffect(() => () => { void finaliseRef.current(); }, []);
  const reorderPhoto = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0) return;
    const photos = [...contentRef.current.photos]; if (!photos[from] || to >= photos.length) return;
    const [m] = photos.splice(from, 1); photos.splice(to, 0, m!);
    update({ ...contentRef.current, photos });
    setPhotoMsg(`Photo moved to position ${to + 1} of ${photos.length}.`);
  };
  /** Use an image from My Media in a photo spot (stored as a reference; the file is not copied). */
  const chooseLibraryImage = async (idx: number, a: MediaAsset) => {
    const slot = contentRef.current.photos[idx]; if (!slot) return;
    if (draftId && !slot.assetId) { await deletePhoto(draftId, slot.id).catch(() => {}); void cloud.photoRemoved(draftId, slot.id); }
    setPhotoErr((e) => ({ ...e, [slot.id]: "" }));
    setContent((c) => { const n = { ...c, photos: c.photos.map((p, i) => (i === idx ? { ...p, assetId: a.id, src: undefined, noSample: true, ...(p.caption ? {} : { caption: "" }) } : p)) }; contentRef.current = n; return n; });
    setDirty(true); setPickFor(null);
  };
  const showSampleArt = (idx: number) => update({ ...content, photos: content.photos.map((p, i) => (i === idx ? { ...p, src: p.sampleSrc, noSample: false } : p)) });
  const patchPhoto = (idx: number, patch: Partial<PhotoSlot>) => update({ ...content, photos: content.photos.map((p, i) => (i === idx ? { ...p, ...patch } : p)) });
  const movePhoto = (idx: number, d: -1 | 1) => { const j = idx + d; if (j >= 0 && j < contentRef.current.photos.length) reorderPhoto(idx, j); };

  /* ----- draft management ----- */
  const doReset = async () => {
    if (idRef.current) await deleteDraft(idRef.current);
    idRef.current = null; setDraftId(null); setName("");
    window.history.replaceState(null, "", `?new=1`);
    setContent(restoreSamples(meta, cloneSample(meta)));
    setErrors({}); setTouched({}); setDirty(false); setDialog(null); setRestored(null);
    setSave({ kind: "idle" });
  };
  const doDelete = async () => { if (idRef.current) await deleteDraft(idRef.current); setDirty(false); router.push("/gifts"); };
  const doDuplicate = async () => {
    if (!persist() || !idRef.current) return;
    const id = await duplicateDraft(idRef.current);
    if (id) { setDirty(false); window.location.assign(`/create/${meta.id}?d=${id}`); }
  };
  const doRename = (v: string) => { setName(v); };
  const commitName = () => { if (idRef.current && name.trim()) renameDraft(idRef.current, name); };

  const problems = useMemo(() => validateContent(meta, content), [meta, content]);
  const missing = Object.keys(problems).length;
  const own = ownPhotos(content).length;
  const attachProblems = validateAttachments(meta.id, content.media);
  const input = "w-full rounded-xl border border-plum/20 bg-white px-4 py-3 text-base text-charcoal placeholder:text-charcoal/40 focus:border-plum focus:outline-none aria-[invalid=true]:border-red-500";
  const { fw, fh, scale } = geo;
  const saveText = save.kind === "saving" ? "Saving on this device…" : save.kind === "saved" ? `Saved on this device at ${new Date(save.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : save.kind === "error" ? save.text : dirty ? "Unsaved changes" : draftId ? "All changes saved on this device" : "Not saved yet. It saves as you type.";

  if (!loaded) return <div className="min-h-screen bg-ivory" aria-busy />;

  const fieldsFor = (g: Group) => meta.fields.filter((f) => groupOf(f) === g);
  const renderField = (f: FieldDef) => {
    const id = `f-${f.key.replace(".", "-")}`;
    const err = errors[f.key]; const val = readField(content, f.key);
    return (
      <div key={f.key}>
        <label htmlFor={id} className="mb-1 flex justify-between gap-3 text-sm font-medium text-midnight">
          <span>{f.label}{f.required && <span className="text-plum"> *</span>}</span>
          {f.max && f.kind !== "date" && f.kind !== "select" && <span className="font-normal text-charcoal/75">{[...val].length}/{f.max}</span>}
        </label>
        {f.kind === "select" ? (
          <select id={id} value={val} onChange={(e) => onField(f, e.target.value)} className={input}>
            <option value="">Viewer&apos;s own timezone</option>
            {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        ) : f.kind === "textarea" ? (
          <textarea id={id} rows={f.key === "message" || f.max! > 500 ? 6 : 4} value={val} onChange={(e) => onField(f, e.target.value)} onBlur={() => blur(f)} aria-invalid={!!err} aria-describedby={err ? `${id}-e` : f.help ? `${id}-h` : undefined} className={input} />
        ) : (
          <input id={id} type={f.kind === "url" ? "url" : f.kind} value={val} placeholder={f.placeholder} onChange={(e) => onField(f, e.target.value)} onBlur={() => blur(f)} aria-invalid={!!err} aria-describedby={err ? `${id}-e` : f.help ? `${id}-h` : undefined} className={input} />
        )}
        {f.help && !err && <p id={`${id}-h`} className="mt-1 text-xs text-charcoal/75">{f.help}</p>}
        {err && <p id={`${id}-e`} role="alert" className="mt-1 text-sm text-red-600">{err}</p>}
      </div>
    );
  };

  return (
    <div className="flex min-h-screen flex-col bg-ivory">
      <header ref={hdr} className="sticky top-0 z-40 border-b border-plum/10 bg-ivory/95 backdrop-blur-sm">
        <div className="mx-auto flex min-h-16 max-w-[1500px] flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2 sm:px-6">
          <Wordmark imgClassName="h-9 sm:h-10" />
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
            <label className="sr-only" htmlFor="draft-name">Draft name</label>
            <input id="draft-name" value={name} placeholder="Name this draft" onChange={(e) => doRename(e.target.value)} onBlur={commitName} maxLength={80} className="hidden h-11 w-48 rounded-full border border-plum/20 bg-white px-4 text-sm sm:block" />
            {backPack && <Link href={backPack} className="px-3 text-sm font-medium text-plum underline-offset-4 hover:underline">← Back to pack</Link>}
            <Link href="/gifts" data-testid="studio-my-gifts" className="hidden px-3 text-sm text-plum underline-offset-4 hover:underline sm:inline">My Gifts</Link>
            <button type="button" onClick={persist} className="btn btn-primary !min-h-11 !px-5 !py-2 text-sm">Save draft</button>
            <AccountMenu />
          </div>
        </div>
        <p role="status" aria-live="polite" className={`mx-auto max-w-[1500px] px-4 pb-2 text-xs sm:px-6 ${save.kind === "error" ? "text-red-700" : "text-charcoal/75"}`}>{saveText}</p>
        <CloudBar cloud={cloud} localId={draftId} next={`/create/${meta.id}${draftId ? `?d=${draftId}` : ""}${packQs && draftId ? packQs : ""}`} />
        {claimId && acctStatus === "signed-in" && (
          <div role="region" aria-label="Save this draft to your account?" data-testid="claim-prompt" className="mx-auto mb-2 max-w-[1500px] px-4 sm:px-6">
            <div className="rounded-xl border border-plum/20 bg-lavender/30 p-3 text-sm text-midnight">
              <p className="font-medium">Save this draft to your account?</p>
              <p className="mt-1 text-charcoal/85">It was started on this device before you signed in. It stays private to this browser unless you choose to add it to your account.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" data-testid="claim-yes" className="btn btn-primary !min-h-10 text-sm" onClick={() => { if (claimDraft(claimId)) { holdCloud(false); scheduleCloud(claimId, 0); } setClaimId(null); }}>Save to my account</button>
                <button type="button" data-testid="claim-no" className="btn btn-ghost !min-h-10 text-sm" onClick={() => setClaimId(null)}>Keep on this device only</button>
              </div>
            </div>
          </div>
        )}
        <div className="flex border-t border-plum/10 lg:hidden" role="tablist" aria-label="Editor view">
          {(["edit", "preview"] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`min-h-12 flex-1 text-sm font-medium capitalize ${tab === t ? "border-b-2 border-plum text-plum" : "text-charcoal/75"}`}>{t === "edit" ? "Edit" : "Live preview"}</button>
          ))}
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-[1500px] flex-1 studio-grid lg:flex-none lg:grid-cols-[minmax(380px,480px)_minmax(0,1fr)]">
        <section aria-label="Personalise" className={`min-w-0 ${tab === "edit" ? "block" : "hidden"} px-4 pb-10 pt-5 sm:px-6 lg:block lg:min-h-0 lg:overflow-y-auto`}>
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-plum/85">{meta.occasionLabel}</p>
          <h1 className="mt-1 text-3xl font-medium text-midnight">{meta.name}</h1>
          {restored ? <p className="mt-2 text-sm text-charcoal/80">{restored}</p> : <p className="mt-2 text-sm text-charcoal/80">You are starting from the sample. Replace the words with your own; the preview updates as you type.</p>}

          <ol className="mt-5 flex snap-x gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] lg:grid lg:grid-cols-3 lg:overflow-visible" aria-label="Steps">
            {steps.map((s, i) => (
              <li key={s} className="shrink-0 snap-start lg:shrink">
                <button type="button" onClick={(e) => { setStep(i); e.currentTarget.scrollIntoView({ inline: "center", block: "nearest" }); }} aria-current={i === step ? "step" : undefined} className={`min-h-11 rounded-full px-4 text-center text-sm leading-tight lg:w-full lg:px-2 ${i === step ? "bg-plum text-ivory" : "border border-plum/20 text-plum"}`}>
                  <span aria-hidden className="mr-1.5 opacity-70">{i + 1}</span>{STEP_LABEL[s]}
                </button>
              </li>
            ))}
          </ol>

          <div className="mt-6 space-y-5">
            {(cur === "details" || cur === "messages" || cur === "experience") && fieldsFor(cur).map(renderField)}

            {cur === "photos" && (
              <fieldset>
                <legend className="mb-2 text-sm font-medium text-midnight">Photographs and captions</legend>
                <p className="sr-only" role="status" aria-live="polite" data-testid="photo-status">{photoMsg}</p>
                {removed && (
                  <div role="status" data-testid="photo-undo" className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-plum/20 bg-lavender/40 px-3 py-2 text-sm text-midnight">
                    <span>Photo {removed.idx + 1} removed.</span>
                    <button type="button" onClick={restorePhoto} className="btn btn-ghost !min-h-10 !px-4 !py-1.5 text-sm">Restore photo</button>
                  </div>
                )}
                <p className="mb-3 text-xs text-charcoal/75">JPG, PNG or WebP up to 12 MB. Photos are resized and stay on this device until you save to your account. “Sample art” shows fictional demonstration artwork so you can see the design. It is never published.</p>
                <label
                  onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
                  onDrop={(e) => { e.preventDefault(); setDrag(false); void addMany(e.dataTransfer.files); }}
                  className={`mb-3 flex min-h-24 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-5 text-center text-sm ${drag ? "border-plum bg-lavender/40" : "border-plum/30 bg-white"}`}>
                  <span className="font-medium text-plum">Choose photos or drop them here</span>
                  <span className="mt-1 text-xs text-charcoal/75">Several at once fill the empty spots in order. Drag the ⠿ handle (or use the arrows) to reorder.</span>
                  <input type="file" multiple accept={PHOTO_RULES.types.join(",")} className="sr-only" aria-label="Add photos" onChange={(e) => { if (e.target.files) void addMany(e.target.files); e.target.value = ""; }} />
                </label>
                <label className="mb-3 flex min-h-11 items-center gap-3 text-sm">
                  <input type="checkbox" checked={content.extras.hidePhotos === "1"} onChange={(e) => update({ ...content, extras: { ...content.extras, hidePhotos: e.target.checked ? "1" : "" } })} className="h-5 w-5 accent-[var(--color-plum)]" />
                  Hide the photo gallery in this gift
                </label>
                <ul className="space-y-4">
                  {content.photos.map((p, i) => {
                    const src = display.photos[i]?.src;
                    const lib = !!p.assetId;
                    const sample = !!src && src === p.sampleSrc;
                    const origin = src || lib ? (sample ? "sample" : "local") : null;
                    return (
                      <li key={p.id} data-photo-item={i} onDragOver={(e) => { if (dragFrom !== null) { e.preventDefault(); setDragOver(i); } }} onDrop={(e) => { if (dragFrom !== null) { e.preventDefault(); e.stopPropagation(); reorderPhoto(dragFrom, i); setDragFrom(null); setDragOver(null); } }} className={`rounded-2xl border bg-white p-3 ${dragOver === i && dragFrom !== null && dragFrom !== i ? "border-plum ring-2 ring-plum/30" : "border-plum/15"} ${dragFrom === i ? "opacity-60" : ""}`}>
                        <div className="flex gap-3">
                          <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-blush">
                            {src ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={src} alt={`Photo ${i + 1} preview`} className="h-full w-full" style={{ objectFit: p.fit ?? "cover", objectPosition: p.focus ? `${p.focus.x}% ${p.focus.y}%` : "50% 40%", ...(p.zoom && p.zoom > 1 ? { transform: `scale(${p.zoom})`, transformOrigin: p.focus ? `${p.focus.x}% ${p.focus.y}%` : "50% 40%" } : {}) }} />
                            ) : <div className="flex h-full items-center justify-center text-center text-[0.65rem] text-plum/85">No photo</div>}
                            {sample && <span className="absolute inset-x-0 bottom-0 bg-midnight/70 py-0.5 text-center text-[0.55rem] uppercase tracking-wider text-ivory">Sample art</span>}
                          </div>
                          <div className="min-w-0 flex-1">
                            <label htmlFor={`cap-${p.id}`} className="sr-only">Caption for photo {i + 1}</label>
                            <input id={`cap-${p.id}`} value={p.caption} maxLength={80} placeholder={`Caption ${i + 1}`} onChange={(e) => patchPhoto(i, { caption: e.target.value })} className={input + " !py-2 text-sm"} />
                            <p className="mt-1 text-xs text-charcoal/75">{lib ? "From My Media" : origin ? (sample ? "Sample art, not published" : originLabel.local) : "Empty. This spot is hidden in the gift."}</p>
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <label className="btn btn-ghost !min-h-10 cursor-pointer !px-4 !py-1.5 text-sm">
                                {src && !sample ? "Replace" : "Add your photo"}
                                <input type="file" accept={PHOTO_RULES.types.join(",")} className="sr-only" aria-label={`${src && !sample ? "Replace" : "Add"} photo ${i + 1}`} onChange={(e) => { const f = e.target.files?.[0]; if (f) void addFileToSlot(i, f); e.target.value = ""; }} />
                              </label>
                              {libraryOn && <button type="button" onClick={() => setPickFor(i)} className="btn btn-ghost !min-h-10 !px-4 !py-1.5 text-sm">Choose from My Media</button>}
                              {(src || lib) && <button type="button" onClick={() => void removePhoto(i)} className="min-h-10 px-3 text-sm text-plum underline-offset-4 hover:underline">Remove</button>}
                              {!src && !lib && p.sampleSrc && <button type="button" onClick={() => showSampleArt(i)} className="min-h-10 px-3 text-sm text-plum underline-offset-4 hover:underline">Show sample art</button>}
                              <span className="ml-auto flex gap-1">
                                <span draggable aria-hidden data-drag-handle={i} title="Drag to reorder" onDragStart={(e) => { setDragFrom(i); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(i)); }} onDragEnd={() => { setDragFrom(null); setDragOver(null); }} className="flex h-10 w-10 cursor-grab select-none items-center justify-center rounded-full border border-plum/20 text-plum active:cursor-grabbing">⠿</span>
                                <button type="button" onClick={() => movePhoto(i, -1)} disabled={i === 0} aria-label={`Move photo ${i + 1} earlier`} className="h-10 w-10 rounded-full border border-plum/20 text-plum disabled:opacity-30">↑</button>
                                <button type="button" onClick={() => movePhoto(i, 1)} disabled={i === content.photos.length - 1} aria-label={`Move photo ${i + 1} later`} className="h-10 w-10 rounded-full border border-plum/20 text-plum disabled:opacity-30">↓</button>
                              </span>
                            </div>
                          </div>
                        </div>
                        {(src || lib) && (
                          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-plum/10 pt-3 text-sm">
                            <label className="col-span-2 block">
                              <span className="mb-1 block text-xs text-charcoal/80">Framing</span>
                              <select value={p.fit ?? "cover"} onChange={(e) => patchPhoto(i, { fit: e.target.value as "cover" | "contain" })} className={input + " !py-2 text-sm"}>
                                <option value="cover">Fill the frame (crop to fit)</option>
                                <option value="contain">Show the whole photo</option>
                              </select>
                            </label>
                            <label className="block"><span className="mb-1 block text-xs text-charcoal/80">Focus left to right</span>
                              <input type="range" min={0} max={100} value={p.focus?.x ?? 50} onChange={(e) => patchPhoto(i, { focus: { x: Number(e.target.value), y: p.focus?.y ?? 40 } })} className="h-11 w-full accent-[var(--color-plum)]" /></label>
                            <label className="block"><span className="mb-1 block text-xs text-charcoal/80">Focus top to bottom</span>
                              <input type="range" min={0} max={100} value={p.focus?.y ?? 40} onChange={(e) => patchPhoto(i, { focus: { x: p.focus?.x ?? 50, y: Number(e.target.value) } })} className="h-11 w-full accent-[var(--color-plum)]" /></label>
                            <label className="col-span-2 block"><span className="mb-1 flex justify-between text-xs text-charcoal/80"><span>Zoom (crop closer)</span><span>{Math.round((p.zoom ?? 1) * 100)}%</span></span>
                              <input type="range" aria-label={`Zoom for photo ${i + 1}`} min={100} max={300} step={5} value={Math.round((p.zoom ?? 1) * 100)} onChange={(e) => patchPhoto(i, { zoom: Number(e.target.value) / 100 })} className="h-11 w-full accent-[var(--color-plum)]" />
                              <span className="block text-[0.7rem] text-charcoal/70">Your original photo is never changed; this only chooses how it is shown.</span></label>
                          </div>
                        )}
                        {cloud.progress[p.id] !== undefined && (
                          <div className="mt-2 flex items-center gap-2 text-xs text-charcoal/80" data-testid={`upload-${i}`}>
                            <progress className="h-2 flex-1" max={100} value={Math.round(cloud.progress[p.id]! * 100)} aria-label={`Upload progress for photo ${i + 1}`} />
                            <span>{Math.round(cloud.progress[p.id]! * 100)}%</span>
                            <button type="button" onClick={() => cloud.cancelPhoto(p.id)} className="min-h-10 px-2 text-plum underline">Cancel upload</button>
                          </div>
                        )}
                        {(photoErr[p.id] || cloud.photoErr[p.id]) && (
                          <p role="alert" className="mt-2 text-sm text-red-600">{photoErr[p.id] || cloud.photoErr[p.id]}
                            {cloud.photoErr[p.id] && cloud.canRetry(p.id) && <button type="button" data-testid={`retry-${i}`} onClick={() => cloud.retryPhoto(p.id)} className="ml-2 min-h-10 font-medium text-plum underline">Retry upload</button>}</p>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {libraryOn && (
                  <label className="mt-4 flex min-h-11 items-center gap-3 text-sm">
                    <input type="checkbox" checked={boothToLibrary} onChange={(e) => setBoothToLibrary(e.target.checked)} className="h-5 w-5 accent-[var(--color-plum)]" />
                    Also keep photos I save from the photo booth in My Media
                  </label>
                )}
                {pickFor !== null && <MediaPicker open kinds={["image"]} title={`Choose a photo for spot ${pickFor + 1}`} onPick={(a) => void chooseLibraryImage(pickFor, a)} onClose={() => setPickFor(null)} />}
              </fieldset>
            )}
            {cur === "photos" && libraryOn && (
              <MediaAttachPanel templateId={meta.id} media={content.media ?? []} display={display.media ?? []} onChange={(m) => update({ ...content, media: m.length ? m : undefined })} />
            )}

            {cur === "style" && (
              <>
                {meta.supportsAccent && (
                  <fieldset>
                    <legend className="mb-2 text-sm font-medium text-midnight">Accent colour</legend>
                    <div className="flex flex-wrap gap-2">
                      {(Object.keys(ACCENTS) as AccentId[]).map((a) => (
                        <label key={a} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm focus-within:outline focus-within:outline-2 focus-within:outline-plum ${content.accent === a ? "border-plum bg-plum/5" : "border-plum/20"}`}>
                          <input type="radio" name="accent" className="sr-only" checked={content.accent === a} onChange={() => update({ ...content, accent: a })} />
                          <span className="h-4 w-4 rounded-full" style={{ background: ACCENTS[a].main }} />{ACCENTS[a].label}
                        </label>
                      ))}
                    </div>
                    <p className="mt-1 text-xs text-charcoal/75">Some templates use their own palette and apply the accent lightly.</p>
                  </fieldset>
                )}
                {meta.supportsMusic && (
                  <div>
                    <label htmlFor="music" className="mb-1 block text-sm font-medium text-midnight">Background music link (optional)</label>
                    <input id="music" type="url" value={content.musicUrl} placeholder="https://…/your-song.mp3" onChange={(e) => update({ ...content, musicUrl: e.target.value })} onBlur={() => setErrors((e) => ({ ...e, musicUrl: validateContent(meta, content).musicUrl ?? "" }))} aria-invalid={!!errors.musicUrl} className={input} />
                    <p className="mt-1 text-xs text-charcoal/75">Only use audio you created or are licensed to use. It never plays by itself: visitors press play.</p>
                    {errors.musicUrl && <p role="alert" className="mt-1 text-sm text-red-600">{errors.musicUrl}</p>}
                  </div>
                )}
              </>
            )}

            {cur === "review" && (
              <div className="space-y-4">
                <ul className="space-y-2 text-sm" aria-label="Checklist">
                  {meta.fields.filter((f) => f.required).map((f) => { const ok = !problems[f.key] && !!readField(content, f.key).trim(); return <li key={f.key} className="flex gap-2"><span aria-hidden>{ok ? "✓" : "•"}</span><span className={ok ? "" : "text-red-700"}>{f.label}: {ok ? "ready" : "needs attention"}</span></li>; })}
                  <li className="flex gap-2"><span aria-hidden>{own ? "✓" : "•"}</span><span>{own} of {meta.photoSlots} of your own photos added. Sample art is never published.</span></li>
                </ul>
                {attachProblems.length > 0 && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{attachProblems[0]}</p>}
                {(content.media?.length ?? 0) > 0 && <p className="text-sm">✓ {content.media!.length} video or voice item{content.media!.length > 1 ? "s" : ""} from My Media. Only items you include are shared with the recipient.</p>}
                {missing > 0 && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{missing} field{missing > 1 ? "s" : ""} need attention before this can be published.</p>}
                <div className="flex flex-wrap gap-3">
                  <Link href={`/preview/${meta.slug}?draft=${draftId ?? "1"}`} onClick={() => persist()} className="btn btn-ghost">Full-screen preview</Link>
                  <Link href={`/create/${meta.id}/publish${draftId ? `?d=${draftId}` : ""}`} onClick={() => persist()} className="btn btn-gold">Continue to publishing</Link>
                </div>
                <p className="text-xs text-charcoal/75">Publishing and payment are not switched on yet. You can still review everything; nothing is uploaded and no link is created.</p>
              </div>
            )}
          </div>

          <div className="mt-8 flex items-center justify-between gap-3 border-t border-plum/10 pt-5">
            <button type="button" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))} className="btn btn-ghost !min-h-11 !px-5 !py-2 text-sm disabled:opacity-40">Back</button>
            <button type="button" disabled={step >= steps.length - 1} onClick={() => setStep((s) => Math.min(steps.length - 1, s + 1))} className="btn btn-primary !min-h-11 !px-5 !py-2 text-sm disabled:opacity-40">Next</button>
          </div>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <button type="button" onClick={() => void doDuplicate()} className="min-h-11 text-plum underline-offset-4 hover:underline">Duplicate draft</button>
            <button type="button" onClick={() => setDialog("reset")} className="min-h-11 text-plum underline-offset-4 hover:underline">Reset changes</button>
            {draftId && <button type="button" onClick={() => setDialog("delete")} className="min-h-11 text-[#9b2c3f] underline-offset-4 hover:underline">Delete draft</button>}
            <Link href="/gifts" className="inline-flex min-h-11 items-center text-plum underline-offset-4 hover:underline sm:hidden">My gifts</Link>
          </div>
        </section>

        <section aria-label="Live preview" className={`${tab === "preview" ? "flex studio-pane-h" : "hidden"} min-h-0 min-w-0 flex-col overflow-hidden bg-lavender/25 lg:flex`}>
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
            <p className="text-sm font-medium text-midnight">Live preview</p>
            <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Preview controls">
              <button type="button" data-testid="studio-replay" onClick={() => { frameReady.current = false; setReplayKey((k) => k + 1); }} className="min-h-10 rounded-full border border-plum/40 bg-white px-4 text-sm text-plum">Replay</button>
              <button type="button" data-testid="studio-skip" onClick={() => toFrame({ type: "giat:skip-intro" })} className="min-h-10 rounded-full border border-plum/40 bg-white px-4 text-sm text-plum">Skip intro</button>
              <button type="button" data-testid="studio-sound" aria-pressed={previewSound === "on"} onClick={() => toFrame({ type: "giat:sound", on: previewSound !== "on" })} className="min-h-10 rounded-full border border-plum/40 bg-white px-4 text-sm text-plum">{previewSound === "on" ? "Preview sound on" : previewSound === "blocked" ? "Sound blocked, retry" : "Preview sound"}</button>
              <Link href={`/preview/${meta.slug}?draft=${draftId ?? "1"}`} onClick={() => persist()} className="inline-flex min-h-10 items-center rounded-full border border-plum/40 bg-white px-4 text-sm text-plum">Full-screen</Link>
              <div className="flex rounded-full border border-plum/40 bg-white p-0.5" role="group" aria-label="Preview size">
                {(["mobile", "desktop"] as const).map((d) => (
                  <button key={d} type="button" aria-pressed={device === d} onClick={() => setDevice(d)} className={`min-h-10 rounded-full px-4 text-sm capitalize ${device === d ? "bg-plum text-ivory" : "text-plum"}`}>{d}</button>
                ))}
              </div>
            </div>
          </div>
          <div ref={setWrapEl} className="relative flex min-h-0 flex-1 items-start justify-center overflow-hidden px-3 pb-3">
            <div style={{ width: fw * scale + (device === "mobile" ? 16 : 2), height: fh * scale + (device === "mobile" ? 16 : 2) }} className={`shrink-0 overflow-hidden bg-white shadow-object ${device === "mobile" ? "rounded-[2.2rem] border-[8px] border-midnight" : "rounded-xl border border-plum/20"}`}>
              <iframe key={replayKey} ref={iframe} data-testid="studio-frame" title={`Live preview of ${meta.name}. Scroll inside to see every scene.`} src={`/preview/${meta.slug}?embed=1`} style={{ width: fw, height: fh, transform: `scale(${scale})`, transformOrigin: "0 0", border: 0 }} />
            </div>
          </div>
        </section>
      </div>

      <ConfirmDialog open={dialog === "reset"} title="Reset to the sample?" body="Your edits and this saved draft, including its photos, will be removed from this device. This cannot be undone." confirmLabel="Yes, reset" onConfirm={() => void doReset()} onCancel={() => setDialog(null)} />
      <ConfirmDialog open={dialog === "delete"} title="Delete this draft?" body="The draft and its photos will be removed from this device. This cannot be undone." confirmLabel="Delete draft" danger onConfirm={() => void doDelete()} onCancel={() => setDialog(null)} />
    </div>
  );
}

/** Waits until it is known whose browser drafts may be opened, so another account's drafts are never flashed or loaded. */
export function Editor(props: Parameters<typeof EditorInner>[0]) { return <ViewerReady><EditorInner {...props} /></ViewerReady>; }
