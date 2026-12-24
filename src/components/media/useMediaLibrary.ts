"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { authService } from "@/lib/auth";
import { libraryDeps } from "@/lib/cloud/client";
import { CloudError } from "@/lib/cloud/errors";
import { assetUsage, deleteAsset, getUsage, listAssets, renameAsset, replaceAssetFile, signedLibraryUrls, uploadAsset, type MediaAsset, type MediaUsage, type UploadOpts } from "@/lib/cloud/library";

export type LibState = "off" | "out" | "loading" | "ready" | "error";
export interface QueueItem { key: string; name: string; progress: number; status: "uploading" | "verifying" | "done" | "error"; error?: string }
export const errText = (e: unknown) => (e instanceof CloudError ? e.message : "Something went wrong. Please try again.");

/** State and actions for My Media. Everything runs as the signed-in customer (row-level security); nothing here can see another account. */
export function useMediaLibrary() {
  const [state, setState] = useState<LibState>("off");
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [usage, setUsage] = useState<MediaUsage | null>(null);
  const [inUse, setInUse] = useState<Record<string, { gifts: { id: string; name: string }[]; published: boolean }>>({});
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [msg, setMsg] = useState("");
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);

  const load = useCallback(async () => {
    const d = libraryDeps();
    if (!d) return setState("off");
    if (!(await authService.session())) return setState("out");
    try {
      const [a, u, use] = await Promise.all([listAssets(d.db), getUsage(d.db), assetUsage(d.db)]);
      const ready = a.filter((x) => x.status === "ready");
      const signed = await signedLibraryUrls(d.db, ready.map((x) => x.path)).catch(() => ({}));
      if (!live.current) return;
      setAssets(a); setUsage(u); setInUse(use); setUrls(signed); setState("ready");
    } catch (e) { if (live.current) { setMsg(errText(e)); setState("error"); } }
  }, []);
  useEffect(() => { setState("loading"); void load(); }, [load]);

  const patchQueue = (key: string, p: Partial<QueueItem>) => setQueue((q) => q.map((i) => (i.key === key ? { ...i, ...p } : i)));
  /** Uploads files one after another (kind to the connection and to the per-hour limit). Returns the assets that were added. */
  const upload = useCallback(async (files: File[] | Blob[], opts: Partial<UploadOpts> = {}): Promise<MediaAsset[]> => {
    const d = libraryDeps(); if (!d) return [];
    const added: MediaAsset[] = [];
    for (const f of files) {
      const key = Math.random().toString(36).slice(2);
      const name = (f as File).name ?? opts.name ?? "Recording";
      setQueue((q) => [...q, { key, name, progress: 0, status: "uploading" }]);
      try {
        const a = await uploadAsset(d, f as File, { ...opts, onProgress: (p) => patchQueue(key, { progress: p, status: p >= 1 ? "verifying" : "uploading" }) });
        patchQueue(key, { progress: 1, status: "done" }); added.push(a);
      } catch (e) { patchQueue(key, { status: "error", error: errText(e) }); }
    }
    if (added.length) await load();
    return added;
  }, [load]);
  const dismiss = (key: string) => setQueue((q) => q.filter((i) => i.key !== key));
  const rename = async (id: string, name: string) => { const d = libraryDeps(); if (!d) return; try { await renameAsset(d.db, id, name); setMsg("Renamed."); await load(); } catch (e) { setMsg(errText(e)); } };
  const remove = async (id: string) => { const d = libraryDeps(); if (!d) return; try { await deleteAsset(d.db, id); setMsg("Deleted from My Media."); await load(); } catch (e) { setMsg(errText(e)); } };
  const replace = async (a: MediaAsset, f: File) => {
    const d = libraryDeps(); if (!d) return; setMsg("Replacing…");
    try { await replaceAssetFile(d, a, f); setMsg("Replaced. Gifts that use it now show the new file."); await load(); } catch (e) { setMsg(errText(e)); await load(); }
  };
  return { state, assets, usage, inUse, urls, queue, msg, setMsg, reload: load, upload, dismiss, rename, remove, replace };
}
