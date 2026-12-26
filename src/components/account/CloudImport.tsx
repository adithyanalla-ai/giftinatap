"use client";
import { useEffect, useState } from "react";
import { cloudDeps } from "@/lib/cloud/client";
import { importAllLocalDrafts, type ImportSummary } from "@/lib/cloud/sync";
import { listGuestDrafts, type DraftMeta } from "@/lib/storage/drafts";
import { getTemplate } from "@/lib/templates/registry";

/**
 * Explicit, per-draft import of guest drafts found on this browser. A shared browser may hold drafts that belong to someone else, so nothing
 * is ever imported automatically: the customer sees each draft, ticks the ones that are theirs, and confirms. Nothing is deleted from the device.
 */
export function CloudImport({ onDone }: { onDone?: () => void }) {
  const [guest, setGuest] = useState<DraftMeta[] | null>(null);
  const [pick, setPick] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [res, setRes] = useState<ImportSummary | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { setGuest(listGuestDrafts().filter((d) => d.status === "draft")); }, [res]);
  if (!guest || (guest.length === 0 && !res)) return null;
  const chosen = guest.filter((d) => pick[d.id]).map((d) => d.id);
  const run = async () => {
    const d = cloudDeps({ storage: false }); if (!d) return setErr("Cloud saving is not available right now.");
    setBusy(true); setErr(""); setRes(null);
    try { setRes(await importAllLocalDrafts(d, chosen, (a, b) => setProgress([a, b]))); onDone?.(); } catch { setErr("We couldn't finish. Nothing on this device was deleted; you can try again."); } finally { setBusy(false); }
  };
  return (
    <section className="mt-6 rounded-3xl border border-plum/15 bg-white p-5" aria-labelledby="imp-h" data-testid="guest-import">
      <h2 id="imp-h" className="text-lg font-medium text-midnight">Drafts found on this device</h2>
      <p className="mt-1 text-sm text-charcoal/80">These were started on this browser before you signed in. Choose only the ones that are yours to keep them in your account. The rest stay on this device and are never added automatically.</p>
      {guest.length > 0 && (
        <ul className="mt-3 divide-y divide-plum/10 text-sm">
          {guest.map((d) => (
            <li key={d.id}>
              <label className="flex min-h-12 cursor-pointer items-center gap-3 py-1">
                <input type="checkbox" checked={!!pick[d.id]} onChange={(e) => setPick({ ...pick, [d.id]: e.target.checked })} className="h-5 w-5 accent-[var(--color-plum)]" />
                <span className="min-w-0 flex-1 truncate"><strong className="font-medium">{d.name}</strong> <span className="text-charcoal/75">· {getTemplate(d.templateId)?.name ?? d.templateId} · {new Date(d.updatedAt).toLocaleDateString()}</span></span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {guest.length > 0 && <button type="button" onClick={run} disabled={busy || chosen.length === 0} className="btn btn-primary mt-3 !min-h-11 text-sm disabled:opacity-50">{busy ? `Saving… ${progress ? `${progress[0]} of ${progress[1]}` : ""}` : `Save ${chosen.length || ""} selected to my account`}</button>}
      {err && <p role="alert" className="mt-3 text-sm text-red-700">{err}</p>}
      {res && <p role="status" className="mt-3 text-sm text-plum">{res.imported} saved{res.alreadyInCloud ? `, ${res.alreadyInCloud} already in your account` : ""}{res.conflicts ? `, ${res.conflicts} differ from a newer version in your account (nothing overwritten)` : ""}{res.failed ? `, ${res.failed} could not be saved yet (still on this device)` : ""}.</p>}
    </section>
  );
}
