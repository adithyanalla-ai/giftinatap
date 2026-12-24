"use client";
import { useState } from "react";
import { cloudDeps } from "@/lib/cloud/client";
import { importAllLocalDrafts, type ImportSummary } from "@/lib/cloud/sync";
import { listDrafts } from "@/lib/storage/drafts";

/** Deliberate local-to-cloud migration. Never automatic; repeating it never duplicates (the local draft id is the dedupe key). */
export function CloudImport() {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [res, setRes] = useState<ImportSummary | null>(null);
  const [err, setErr] = useState("");
  const count = typeof window === "undefined" ? 0 : listDrafts().filter((d) => d.status === "draft").length;
  const run = async () => {
    const d = cloudDeps({ storage: false }); if (!d) return setErr("Cloud saving is not available right now.");
    setBusy(true); setErr(""); setRes(null);
    try { setRes(await importAllLocalDrafts(d, (a, b) => setProgress([a, b]))); } catch { setErr("We couldn't finish. Nothing on this device was changed; you can try again."); } finally { setBusy(false); }
  };
  return (
    <section className="mt-6 rounded-3xl border border-plum/15 bg-white p-6" aria-labelledby="imp-h">
      <h2 id="imp-h" className="text-xl font-medium">Save this device&apos;s drafts to your account</h2>
      <p className="mt-1 text-sm text-charcoal/80">{count} draft{count === 1 ? "" : "s"} on this device. Copies are uploaded to your private account with their photos. Your drafts on this device stay as they are, importing twice never creates duplicates, and a newer version already in your account is never overwritten.</p>
      <button type="button" onClick={run} disabled={busy || count === 0} className="btn btn-ghost mt-4 !min-h-11 text-sm disabled:opacity-50">{busy ? `Saving… ${progress ? `${progress[0]} of ${progress[1]}` : ""}` : "Save my drafts to my account"}</button>
      {err && <p role="alert" className="mt-3 text-sm text-red-700">{err}</p>}
      {res && <p role="status" className="mt-3 text-sm text-plum">{res.imported} saved, {res.alreadyInCloud} already in your account{res.conflicts ? `, ${res.conflicts} differ from a newer version in your account (kept as is)` : ""}{res.failed ? `, ${res.failed} could not be saved` : ""}.</p>}
    </section>
  );
}
