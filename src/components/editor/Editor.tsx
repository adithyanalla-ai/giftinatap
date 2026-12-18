"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Wordmark } from "@/components/ui/Wordmark";
import { publishing } from "@/lib/publishing";
import { ACCENTS, cloneSample, readField, restoreSamples, writeField } from "@/lib/templates/registry";
import {
  PHOTO_RULES,
  clearDraft,
  deletePhoto,
  hydratePhotos,
  loadDraft,
  putPhoto,
  saveDraft,
  validatePhotoFile,
} from "@/lib/storage/drafts";
import type { AccentId, FieldDef, GiftContent, PhotoSlot, TemplateMeta } from "@/lib/templates/types";

type Errors = Record<string, string>;
type Tab = "edit" | "preview";
type Device = "mobile" | "desktop";

function validate(meta: TemplateMeta, c: GiftContent): Errors {
  const e: Errors = {};
  for (const f of meta.fields) {
    const v = readField(c, f.key).trim();
    if (f.required && !v) e[f.key] = `${f.label} is required.`;
    else if (f.max && v.length > f.max) e[f.key] = `Please keep this under ${f.max} characters.`;
    else if (f.kind === "date" && v && Number.isNaN(Date.parse(v))) e[f.key] = "Enter a valid date.";
  }
  if (c.musicUrl && !/^https?:\/\/\S+\.(mp3|m4a|ogg|wav)(\?\S*)?$/i.test(c.musicUrl)) {
    e.musicUrl = "Use a direct link to an audio file you are licensed to use (mp3, m4a, ogg or wav).";
  }
  return e;
}

export function Editor({ meta }: { meta: TemplateMeta }) {
  const [content, setContent] = useState<GiftContent>(() => restoreSamples(meta, cloneSample(meta)));
  const [loaded, setLoaded] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [photoErr, setPhotoErr] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<{ text: string; ok: boolean } | null>(null);
  const [dirty, setDirty] = useState(false);
  const [tab, setTab] = useState<Tab>("edit");
  const [device, setDevice] = useState<Device>("mobile");
  const [confirmReset, setConfirmReset] = useState(false);
  const [replayKey, setReplayKey] = useState(0);
  const [review, setReview] = useState(false);
  const urls = useRef<string[]>([]);
  const iframe = useRef<HTMLIFrameElement>(null);
  const frameReady = useRef(false);
  const wrap = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  /* Load a saved draft (text + photos) for this exact template. */
  useEffect(() => {
    let live = true;
    const d = loadDraft(meta.id);
    if (!d) {
      setLoaded(true);
      return;
    }
    hydratePhotos(meta.id, d.content).then((r) => {
      if (!live) return r.revoke();
      urls.current.push(...r.content.photos.flatMap((p) => (p.src ? [p.src] : [])));
      setContent(restoreSamples(meta, r.content));
      setStatus({ text: `Draft restored from this device (${new Date(d.updatedAt).toLocaleString()}).`, ok: true });
      setLoaded(true);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta.id]);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  /* Push content to the live preview frame. */
  const push = useCallback(() => {
    iframe.current?.contentWindow?.postMessage({ type: "giat:content", content }, window.location.origin);
  }, [content]);
  useEffect(() => {
    if (frameReady.current) push();
  }, [push]);
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.data?.type === "giat:ready") {
        frameReady.current = true;
        push();
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [push]);

  /* Scale the frame to fit its container. */
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth - 24;
      const h = el.clientHeight;
      const fw = device === "mobile" ? 390 : 1280;
      const fh = device === "mobile" ? 780 : 800;
      setScale(Math.min(1, w / fw, h / fh));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [device, tab]);

  const update = (next: GiftContent) => {
    setContent(next);
    setDirty(true);
    setStatus(null);
  };

  const onField = (f: FieldDef, v: string) => {
    update(writeField(content, f.key, v));
    if (touched[f.key]) setErrors((e) => ({ ...e, [f.key]: validate(meta, writeField(content, f.key, v))[f.key] ?? "" }));
  };
  const blur = (f: FieldDef) => {
    setTouched((t) => ({ ...t, [f.key]: true }));
    setErrors((e) => ({ ...e, [f.key]: validate(meta, content)[f.key] ?? "" }));
  };

  const onPhoto = async (idx: number, file: File | undefined) => {
    const slot = content.photos[idx];
    if (!file || !slot) return;
    const bad = validatePhotoFile(file);
    if (bad) return setPhotoErr((p) => ({ ...p, [slot.id]: bad }));
    try {
      const blob = await putPhoto(meta.id, slot.id, file);
      const url = URL.createObjectURL(blob);
      urls.current.push(url);
      setPhotoErr((p) => ({ ...p, [slot.id]: "" }));
      update({ ...content, photos: content.photos.map((p, i) => (i === idx ? { ...p, src: url } : p)) });
    } catch {
      setPhotoErr((p) => ({ ...p, [slot.id]: "That image could not be read. Try a different file." }));
    }
  };
  const removePhoto = async (idx: number) => {
    const slot = content.photos[idx];
    if (!slot) return;
    await deletePhoto(meta.id, slot.id);
    update({ ...content, photos: content.photos.map((p, i) => (i === idx ? { ...p, src: undefined, noSample: true } : p)) });
  };
  const showSampleArt = (idx: number) => update({ ...content, photos: content.photos.map((p, i) => (i === idx ? { ...p, src: p.sampleSrc, noSample: false } : p)) });
  const patchPhoto = (idx: number, patch: Partial<PhotoSlot>) => update({ ...content, photos: content.photos.map((p, i) => (i === idx ? { ...p, ...patch } : p)) });
  /** Slots move together with their ids, so each stored customer photo stays attached to the right slot. */
  const movePhoto = (idx: number, d: -1 | 1) => {
    const j = idx + d;
    if (j < 0 || j >= content.photos.length) return;
    const photos = [...content.photos];
    [photos[idx], photos[j]] = [photos[j]!, photos[idx]!];
    update({ ...content, photos });
  };

  const save = () => {
    const errs = validate(meta, content);
    setErrors(errs);
    setTouched(Object.fromEntries(meta.fields.map((f) => [f.key, true])));
    const ok = saveDraft(meta.id, content);
    setDirty(!ok);
    setStatus(
      ok
        ? { text: `Draft saved on this device at ${new Date().toLocaleTimeString()}. It is not uploaded anywhere.`, ok: true }
        : { text: "Your browser blocked saving. Check that storage is enabled.", ok: false },
    );
  };

  const reset = async () => {
    await clearDraft(meta.id);
    setContent(restoreSamples(meta, cloneSample(meta)));
    setErrors({});
    setTouched({});
    setDirty(false);
    setConfirmReset(false);
    setStatus({ text: "Back to the sample content. Your saved draft was removed from this device.", ok: true });
  };

  const missing = useMemo(() => Object.values(validate(meta, content)).length, [meta, content]);
  const input = "w-full rounded-xl border border-plum/20 bg-white px-4 py-3 text-base text-charcoal placeholder:text-charcoal/40 focus:border-plum focus:outline-none aria-[invalid=true]:border-red-500";

  const fw = device === "mobile" ? 390 : 1280;
  const fh = device === "mobile" ? 780 : 800;

  if (!loaded) return <div className="min-h-screen bg-ivory" aria-busy />;

  return (
    <div className="flex min-h-screen flex-col bg-ivory">
      <header className="sticky top-0 z-40 border-b border-plum/10 bg-ivory/95">
        <div className="mx-auto flex h-16 max-w-[1500px] items-center justify-between gap-3 px-4 sm:px-6">
          <Wordmark />
          <div className="flex items-center gap-2">
            <Link href="/#collection" className="hidden px-3 text-sm text-plum underline-offset-4 hover:underline sm:inline">All templates</Link>
            <button type="button" onClick={save} className="btn btn-primary !min-h-11 !px-5 !py-2 text-sm">Save draft</button>
          </div>
        </div>
        <div className="flex border-t border-plum/10 lg:hidden" role="tablist" aria-label="Editor view">
          {(["edit", "preview"] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`min-h-12 flex-1 text-sm font-medium capitalize ${tab === t ? "border-b-2 border-plum text-plum" : "text-charcoal/60"}`}>{t === "edit" ? "Edit" : "Live preview"}</button>
          ))}
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-[1500px] flex-1 lg:grid-cols-[minmax(380px,460px)_1fr]">
        <section aria-label="Personalise" className={`${tab === "edit" ? "block" : "hidden"} px-4 py-6 sm:px-6 lg:block lg:max-h-[calc(100vh-4rem)] lg:overflow-y-auto`}>
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-plum/70">{meta.occasionLabel}</p>
          <h1 className="mt-1 text-3xl font-medium text-midnight">{meta.name}</h1>
          <p className="mt-2 text-sm text-charcoal/70">You are starting from the sample. Replace the words with your own and the preview updates as you type.</p>

          <div className="mt-6 space-y-5">
            {meta.fields.map((f) => {
              const id = `f-${f.key.replace(".", "-")}`;
              const err = errors[f.key];
              const val = readField(content, f.key);
              return (
                <div key={f.key}>
                  <label htmlFor={id} className="mb-1 flex justify-between text-sm font-medium text-midnight">
                    <span>{f.label}{f.required && <span className="text-plum"> *</span>}</span>
                    {f.max && f.kind !== "date" && f.kind !== "select" && <span className="font-normal text-charcoal/50">{val.length}/{f.max}</span>}
                  </label>
                  {f.kind === "select" ? (
                    <select id={id} value={val} onChange={(e) => onField(f, e.target.value)} className={input}>
                      <option value="">Viewer&apos;s own timezone</option>
                      {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  ) : f.kind === "textarea" ? (
                    <textarea id={id} rows={f.key === "message" ? 5 : 4} value={val} maxLength={f.max ? f.max + 50 : undefined} onChange={(e) => onField(f, e.target.value)} onBlur={() => blur(f)} aria-invalid={!!err} aria-describedby={err ? `${id}-e` : f.help ? `${id}-h` : undefined} className={input} />
                  ) : (
                    <input id={id} type={f.kind === "url" ? "url" : f.kind} value={val} placeholder={f.placeholder} onChange={(e) => onField(f, e.target.value)} onBlur={() => blur(f)} aria-invalid={!!err} aria-describedby={err ? `${id}-e` : f.help ? `${id}-h` : undefined} className={input} />
                  )}
                  {f.help && !err && <p id={`${id}-h`} className="mt-1 text-xs text-charcoal/60">{f.help}</p>}
                  {err && <p id={`${id}-e`} role="alert" className="mt-1 text-sm text-red-600">{err}</p>}
                </div>
              );
            })}

            {meta.supportsAccent && (
              <fieldset>
                <legend className="mb-2 text-sm font-medium text-midnight">Accent colour</legend>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(ACCENTS) as AccentId[]).map((a) => (
                    <label key={a} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm ${content.accent === a ? "border-plum bg-plum/5" : "border-plum/20"}`}>
                      <input type="radio" name="accent" className="sr-only" checked={content.accent === a} onChange={() => update({ ...content, accent: a })} />
                      <span className="h-4 w-4 rounded-full" style={{ background: ACCENTS[a].main }} />{ACCENTS[a].label}
                    </label>
                  ))}
                </div>
                <p className="mt-1 text-xs text-charcoal/60">Some templates use their own palette and apply the accent lightly.</p>
              </fieldset>
            )}

            {meta.photoSlots > 0 && (
              <fieldset>
                <legend className="mb-2 text-sm font-medium text-midnight">Photographs and captions</legend>
                <p className="mb-3 text-xs text-charcoal/60">JPG, PNG or WebP up to 12 MB. Photos are resized and stay on this device. Slots marked “Sample art” show demonstration artwork of fictional people so you can see the design. It is never published: replace it with your own photo, or remove it.</p>
                <label className="mb-3 flex min-h-11 items-center gap-3 text-sm">
                  <input type="checkbox" checked={content.extras.hidePhotos === "1"} onChange={(e) => update({ ...content, extras: { ...content.extras, hidePhotos: e.target.checked ? "1" : "" } })} className="h-5 w-5 accent-[var(--color-plum)]" />
                  Hide the photo gallery in this gift
                </label>
                <ul className="space-y-4">
                  {content.photos.map((p, i) => {
                    const sample = !!p.src && p.src === p.sampleSrc;
                    return (
                      <li key={p.id} className="rounded-2xl border border-plum/15 bg-white p-3">
                        <div className="flex gap-3">
                          <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-blush">
                            {p.src ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={p.src} alt={`Photo ${i + 1} preview`} className="h-full w-full" style={{ objectFit: p.fit ?? "cover", objectPosition: p.focus ? `${p.focus.x}% ${p.focus.y}%` : "50% 40%" }} />
                            ) : (
                              <div className="flex h-full items-center justify-center text-center text-[0.65rem] text-plum/70">No photo</div>
                            )}
                            {sample && <span className="absolute inset-x-0 bottom-0 bg-midnight/70 py-0.5 text-center text-[0.55rem] uppercase tracking-wider text-ivory">Sample art</span>}
                          </div>
                          <div className="min-w-0 flex-1">
                            <label htmlFor={`cap-${p.id}`} className="sr-only">Caption for photo {i + 1}</label>
                            <input id={`cap-${p.id}`} value={p.caption} maxLength={80} placeholder={`Caption ${i + 1}`} onChange={(e) => patchPhoto(i, { caption: e.target.value })} className={input + " !py-2 text-sm"} />
                            <p className="mt-1 text-xs text-charcoal/55">{p.src ? (sample ? "Sample art, not published" : "Your photo") : "Empty. This spot is hidden in the gift."}</p>
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <label className="btn btn-ghost !min-h-10 cursor-pointer !px-4 !py-1.5 text-sm">
                                {p.src && !sample ? "Replace" : "Add your photo"}
                                <input type="file" accept={PHOTO_RULES.types.join(",")} className="sr-only" onChange={(e) => { void onPhoto(i, e.target.files?.[0]); e.target.value = ""; }} />
                              </label>
                              {p.src && <button type="button" onClick={() => void removePhoto(i)} className="min-h-10 px-3 text-sm text-plum underline-offset-4 hover:underline">Remove</button>}
                              {!p.src && p.sampleSrc && <button type="button" onClick={() => showSampleArt(i)} className="min-h-10 px-3 text-sm text-plum underline-offset-4 hover:underline">Show sample art</button>}
                              <span className="ml-auto flex gap-1">
                                <button type="button" onClick={() => movePhoto(i, -1)} disabled={i === 0} aria-label={`Move photo ${i + 1} earlier`} className="h-10 w-10 rounded-full border border-plum/20 text-plum disabled:opacity-30">↑</button>
                                <button type="button" onClick={() => movePhoto(i, 1)} disabled={i === content.photos.length - 1} aria-label={`Move photo ${i + 1} later`} className="h-10 w-10 rounded-full border border-plum/20 text-plum disabled:opacity-30">↓</button>
                              </span>
                            </div>
                          </div>
                        </div>
                        {p.src && (
                          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-plum/10 pt-3 text-sm">
                            <label className="col-span-2 block">
                              <span className="mb-1 block text-xs text-charcoal/70">Fit</span>
                              <select value={p.fit ?? "cover"} onChange={(e) => patchPhoto(i, { fit: e.target.value as "cover" | "contain" })} className={input + " !py-2 text-sm"}>
                                <option value="cover">Fill the frame</option>
                                <option value="contain">Show whole photo</option>
                              </select>
                            </label>
                            <label className="block">
                              <span className="mb-1 block text-xs text-charcoal/70">Focus left to right</span>
                              <input type="range" min={0} max={100} value={p.focus?.x ?? 50} onChange={(e) => patchPhoto(i, { focus: { x: Number(e.target.value), y: p.focus?.y ?? 40 } })} className="h-11 w-full accent-[var(--color-plum)]" />
                            </label>
                            <label className="block">
                              <span className="mb-1 block text-xs text-charcoal/70">Focus top to bottom</span>
                              <input type="range" min={0} max={100} value={p.focus?.y ?? 40} onChange={(e) => patchPhoto(i, { focus: { x: p.focus?.x ?? 50, y: Number(e.target.value) } })} className="h-11 w-full accent-[var(--color-plum)]" />
                            </label>
                          </div>
                        )}
                        {photoErr[p.id] && <p role="alert" className="mt-2 text-sm text-red-600">{photoErr[p.id]}</p>}
                      </li>
                    );
                  })}
                </ul>
              </fieldset>
            )}

            {meta.supportsMusic && (
              <div>
                <label htmlFor="music" className="mb-1 block text-sm font-medium text-midnight">Background music link (optional)</label>
                <input id="music" type="url" value={content.musicUrl} placeholder="https://…/your-song.mp3" onChange={(e) => update({ ...content, musicUrl: e.target.value })} onBlur={() => setErrors((e) => ({ ...e, musicUrl: validate(meta, content).musicUrl ?? "" }))} aria-invalid={!!errors.musicUrl} className={input} />
                <p className="mt-1 text-xs text-charcoal/60">Only use audio you created or are licensed to use. Visitors press play themselves.</p>
                {errors.musicUrl && <p role="alert" className="mt-1 text-sm text-red-600">{errors.musicUrl}</p>}
              </div>
            )}
          </div>

          <div className="mt-8 space-y-3 border-t border-plum/10 pt-6">
            {status && <p role="status" className={`rounded-xl px-4 py-3 text-sm ${status.ok ? "bg-lavender/40" : "bg-red-50 text-red-700"}`}>{status.text}</p>}
            {dirty && <p className="text-xs text-charcoal/60">You have changes that are not saved to this device yet.</p>}
            {missing > 0 && <p className="text-xs text-charcoal/60">{missing} field{missing > 1 ? "s" : ""} still need attention before this is ready to publish.</p>}
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={save} className="btn btn-primary">Save draft</button>
              <Link href={`/preview/${meta.slug}?draft=1`} onClick={save} className="btn btn-ghost">Full-screen preview</Link>
              {!confirmReset ? (
                <button type="button" onClick={() => setConfirmReset(true)} className="min-h-12 px-3 text-sm text-plum underline-offset-4 hover:underline">Reset changes</button>
              ) : (
                <span className="flex items-center gap-2 text-sm">
                  Discard your edits and draft?
                  <button type="button" onClick={() => void reset()} className="btn btn-primary !min-h-10 !px-4 !py-1.5 text-sm">Yes, reset</button>
                  <button type="button" onClick={() => setConfirmReset(false)} className="px-2 underline">Cancel</button>
                </span>
              )}
            </div>
            <div className="rounded-2xl border border-gold/50 bg-gold/10 p-4">
              <button type="button" onClick={() => { save(); setReview(true); }} className="btn btn-gold w-full">Review and publish</button>
              <p className="mt-2 text-xs text-charcoal/70">Review your gift before publishing. Publishing is not enabled yet, so nothing is uploaded and no link is created. Your draft stays on this device.</p>
            </div>
          </div>
        </section>

        <section aria-label="Live preview" className={`${tab === "preview" ? "flex" : "hidden"} min-w-0 flex-col overflow-hidden bg-lavender/25 lg:flex lg:max-h-[calc(100vh-4rem)]`}>
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <p className="text-sm font-medium text-midnight">Live preview</p>
            <div className="flex items-center gap-2">
            <button type="button" onClick={() => { frameReady.current = false; setReplayKey((k) => k + 1); }} className="min-h-10 rounded-full border border-plum/20 bg-white px-4 text-sm text-plum">Replay</button>
            <div className="flex rounded-full border border-plum/20 bg-white p-0.5" role="group" aria-label="Preview size">
              {(["mobile", "desktop"] as const).map((d) => (
                <button key={d} type="button" aria-pressed={device === d} onClick={() => setDevice(d)} className={`min-h-10 rounded-full px-4 text-sm capitalize ${device === d ? "bg-plum text-ivory" : "text-plum"}`}>{d}</button>
              ))}
            </div>
            </div>
          </div>
          <div ref={wrap} className="flex min-h-[70vh] flex-1 items-start justify-center overflow-hidden px-3 pb-6 lg:min-h-0">
            <div style={{ width: fw * scale, height: fh * scale }} className={`shrink-0 overflow-hidden bg-white shadow-object ${device === "mobile" ? "rounded-[2.2rem] border-[8px] border-midnight" : "rounded-xl border border-plum/20"}`}>
              <iframe key={replayKey} ref={iframe} title={`Live preview of ${meta.name}`} src={`/preview/${meta.slug}?embed=1`} style={{ width: fw, height: fh, transform: `scale(${scale})`, transformOrigin: "0 0", border: 0 }} />
            </div>
          </div>
        </section>
      </div>
      {review && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-midnight/60 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="rev-t" onKeyDown={(e) => e.key === "Escape" && setReview(false)}>
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-ivory p-6 shadow-object">
            <h2 id="rev-t" className="text-2xl font-medium text-midnight">Review before publishing</h2>
            <ul className="mt-4 space-y-2 text-sm">
              {meta.fields.filter((f) => f.required).map((f) => {
                const ok = !!readField(content, f.key).trim();
                return <li key={f.key} className="flex items-start gap-2"><span aria-hidden>{ok ? "✓" : "•"}</span><span className={ok ? "text-charcoal" : "text-red-700"}>{f.label}: {ok ? "ready" : "missing"}</span></li>;
              })}
              <li className="flex items-start gap-2"><span aria-hidden>{content.photos.filter((p) => p.src && p.src !== p.sampleSrc).length ? "✓" : "•"}</span><span>{content.photos.filter((p) => p.src && p.src !== p.sampleSrc).length} of {meta.photoSlots} of your own photos added. Sample art is never published.</span></li>
            </ul>
            {missing > 0 && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{missing} field{missing > 1 ? "s" : ""} need attention before this can be published.</p>}
            <p role="status" className="mt-4 rounded-xl bg-lavender/40 px-4 py-3 text-sm">
              {publishing.isConfigured() ? "Ready to publish." : "Publishing is not available yet, so no link can be created. Your draft is saved on this device and nothing has been uploaded."}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={`/preview/${meta.slug}?draft=1`} className="btn btn-ghost">Full-screen preview</Link>
              <button type="button" disabled={!publishing.isConfigured() || missing > 0} className="btn btn-gold disabled:cursor-not-allowed disabled:opacity-50">Publish</button>
              <button type="button" autoFocus onClick={() => setReview(false)} className="min-h-12 px-3 text-sm text-plum underline">Back to editing</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}