"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { cloudDeps } from "@/lib/cloud/client";
import { CloudError } from "@/lib/cloud/errors";
import { pullCloudGift, keepLocalAsNewCloudDraft, pushLocalDraft, pushPhotoAdded, pushPhotoRemoved, getLink } from "@/lib/cloud/sync";
import type { CloudGift } from "@/lib/cloud/gifts";
import { authService } from "@/lib/auth";

export type CloudState =
  | { kind: "off" }
  | { kind: "signed-out" }
  | { kind: "idle" }
  | { kind: "pending" }
  | { kind: "syncing" }
  | { kind: "synced"; at: number }
  | { kind: "offline"; text: string }
  | { kind: "failed"; text: string }
  | { kind: "locked" }
  | { kind: "conflict"; cloud: CloudGift };

/**
 * Optional cloud layer for the studio. The local draft is always saved first and is never blocked by the cloud: a failure here shows
 * a status and retries on the next change, it never loses or blocks local work.
 */
export function useCloudSync() {
  const [state, setState] = useState<CloudState>({ kind: "off" });
  const [photoErr, setPhotoErr] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [note, setNote] = useState("");
  const timer = useRef<number | null>(null);
  const running = useRef(false);
  const again = useRef<string | null>(null);
  const signedIn = useRef(false);
  /** While a guest draft is waiting for the customer's explicit "save to my account" decision, nothing is sent to the account. */
  const held = useRef(false);

  useEffect(() => {
    if (!cloudDeps({ storage: false })) return;
    authService.session().then((s) => { signedIn.current = !!s; setState(s ? { kind: "idle" } : { kind: "signed-out" }); });
  }, []);

  const run = useCallback(async (localId: string) => {
    const d = cloudDeps({ storage: false });
    if (!d || !signedIn.current || held.current) return;
    if (running.current) { again.current = localId; return; }
    running.current = true; setState({ kind: "syncing" });
    try {
      const r = await pushLocalDraft(d, localId);
      if (r.ok) setState({ kind: "synced", at: Date.now() });
      else if (r.reason === "conflict") setState({ kind: "conflict", cloud: r.cloud });
      else if (r.reason === "locked") setState({ kind: "locked" });
      else setState({ kind: "offline", text: "This gift is no longer in your account." });
    } catch (e) {
      if (typeof navigator !== "undefined" && navigator.onLine === false) setState({ kind: "offline", text: "You're offline. Your draft is saved on this device and will sync when you're back online." });
      else setState({ kind: "failed", text: e instanceof CloudError ? e.message : "We couldn't reach your account. Your draft is safe on this device; we'll try again with your next change." });
    } finally {
      running.current = false;
      if (again.current) { const n = again.current; again.current = null; void run(n); }
    }
  }, []);

  const schedule = useCallback((localId: string, delay = 2500) => {
    if (timer.current) window.clearTimeout(timer.current);
    if (!signedIn.current || held.current) return;
    // The last confirmed save no longer describes the draft: say so until the next save is confirmed by the server.
    setState((s) => (s.kind === "conflict" || s.kind === "locked" ? s : { kind: "pending" }));
    timer.current = window.setTimeout(() => void run(localId), delay);
  }, [run]);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);
  useEffect(() => {
    const online = () => setState((s) => (s.kind === "offline" || s.kind === "failed" ? { kind: "idle" } : s));
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  }, []);

  /** The latest upload per photo spot, kept so a failed or cancelled upload can be retried without choosing the file again. */
  const attempts = useRef<Record<string, { localId: string; blob: Blob; ctl: AbortController | null }>>({});
  const photoAdded = useCallback(async (localId: string, slotId: string, blob: Blob) => {
    const d = cloudDeps(); if (!d || !signedIn.current || !getLink(localId)) return;
    attempts.current[slotId]?.ctl?.abort(); // a newer file for the same spot replaces an upload still in flight
    const ctl = new AbortController();
    attempts.current[slotId] = { localId, blob, ctl };
    setProgress((p) => ({ ...p, [slotId]: 0.01 }));
    setPhotoErr((p) => ({ ...p, [slotId]: "" }));
    try {
      await pushPhotoAdded({ ...d, upload: (path, blob2, on) => d.upload(path, blob2, (f) => { setProgress((p) => ({ ...p, [slotId]: f })); on?.(f); }, ctl.signal) }, localId, slotId, blob);
      delete attempts.current[slotId];
    } catch (e) {
      if (ctl.signal.aborted && attempts.current[slotId]?.ctl !== ctl) return; // superseded by a newer upload: say nothing
      const cancelled = (e as { name?: string })?.name === "AbortError";
      if (attempts.current[slotId]) attempts.current[slotId]!.ctl = null;
      setPhotoErr((p) => ({ ...p, [slotId]: cancelled ? "Upload cancelled. The photo is saved on this device; you can retry the upload." : (e instanceof CloudError ? e.message : "Upload failed.") + " The photo is saved on this device." }));
    } finally { if (attempts.current[slotId]?.ctl === ctl || !attempts.current[slotId]) setProgress((p) => { const n = { ...p }; delete n[slotId]; return n; }); }
  }, []);
  /** Stops an upload in progress. Nothing is deleted: the photo stays on this device. */
  const cancelPhoto = useCallback((slotId: string) => { attempts.current[slotId]?.ctl?.abort(); }, []);
  /** Whether this spot has an upload that failed or was cancelled and can be tried again. */
  const canRetry = useCallback((slotId: string) => !!attempts.current[slotId] && !attempts.current[slotId]!.ctl, []);
  const retryPhoto = useCallback((slotId: string) => { const a = attempts.current[slotId]; if (a) void photoAdded(a.localId, slotId, a.blob); }, [photoAdded]);
  const photoRemoved = useCallback(async (localId: string, slotId: string) => {
    attempts.current[slotId]?.ctl?.abort(); delete attempts.current[slotId];
    const d = cloudDeps(); if (!d || !signedIn.current) return;
    try { await pushPhotoRemoved(d, localId, slotId); } catch { /* removed locally; the next sync reconciles */ }
  }, []);

  /** Conflict resolution. */
  const useCloudVersion = useCallback(async (localId: string, giftId: string) => {
    const d = cloudDeps({ storage: false }); if (!d) return;
    setState({ kind: "syncing" });
    try { await pullCloudGift(d.db, giftId, { replaceLocalId: localId }); window.location.reload(); }
    catch (e) { setState({ kind: "offline", text: e instanceof CloudError ? e.message : "Couldn't load the cloud version." }); }
  }, []);

  /** Conflict option: keep this device's version as a NEW cloud draft; the existing cloud version is left exactly as it is. */
  const keepLocalAsNew = useCallback(async (localId: string) => {
    const d = cloudDeps(); if (!d) return;
    setState({ kind: "syncing" });
    try { await keepLocalAsNewCloudDraft(d, localId); setState({ kind: "synced", at: Date.now() }); setNote("Saved as a new draft in your account. Your other version is unchanged."); }
    catch (e) { setState({ kind: "offline", text: e instanceof CloudError ? e.message : "Couldn't save a separate copy." }); }
  }, []);

  const hold = useCallback((v: boolean) => { held.current = v; if (v && timer.current) window.clearTimeout(timer.current); }, []);
  return { state, hold, schedule, run, photoAdded, photoRemoved, cancelPhoto, retryPhoto, canRetry, photoErr, progress, useCloudVersion, keepLocalAsNew, note, setState };
}
