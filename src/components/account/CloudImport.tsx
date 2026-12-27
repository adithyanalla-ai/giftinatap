"use client";
import { useEffect, useState } from "react";
import { cloudDeps } from "@/lib/cloud/client";
import { importAllLocalDrafts, type ImportSummary } from "@/lib/cloud/sync";
import { importGuestPacks, type PackImportSummary } from "@/lib/cloud/packs";
import { listGuestDrafts, type DraftMeta } from "@/lib/storage/drafts";
import { listGuestPackDrafts, type PackDraft } from "@/lib/storage/packs";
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
  const [guestPacks, setGuestPacks] = useState<PackDraft[]>([]);
  const [packPick, setPackPick] = useState<Record<string, boolean>>({});
  const [packRes, setPackRes] = useState<PackImportSummary | null>(null);
  useEffect(() => { setGuest(listGuestDrafts().filter((d) => d.status === "draft")); setGuestPacks(listGuestPackDrafts()); }, [res, packRes]);
  if (!guest || (guest.length === 0 && guestPacks.length === 0 && !res && !packRes)) return null;
  const chosen = guest.filter((d) => pick[d.id]).map((d) => d.id);
  const chosenPacks = guestPacks.filter((p) => packPick[p.id]).map((p) => p.id);
  const runPacks = async () => {
    const d = cloudDeps({ storage: false }); if (!d) return setErr("Cloud saving is not available right now.");
    setBusy(true); setErr(""); setPackRes(null);
    try { setPackRes(await importGuestPacks(d, chosenPacks)); onDone?.(); } catch { setErr("We couldn't finish. Nothing on this device was deleted; you can try again."); } finally { setBusy(false); }
  };
  const run = async () => {
    const d = cloudDeps({ storage: false }); if (!d) return setErr("Cloud saving is not available right now.");
    setBusy(true); setErr(""); setRes(null);
    try { setRes(await importAllLocalDrafts(d, chosen, (a, b) => setProgress([a, b]))); onDone?.(); } catch { setErr("We couldn't finish. Nothing on this device was deleted; you can try again."); } finally { setBusy(false); }
  };
  return (
    <section className="mt-6 rounded-3xl border border-plum/15 bg-white p-5" aria-labelledby="imp-h" data-testid="guest-import">
      <h2 id="imp-h" className="text-lg font-medium text-midnight">Found on this device</h2>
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
      {guestPacks.length > 0 && (
        <div className="mt-5 border-t border-plum/10 pt-4" data-testid="guest-pack-import">
          <h3 className="text-base font-medium text-midnight">Gift pack workspaces found on this device</h3>
          <p className="mt-1 text-sm text-charcoal/80">Choosing a pack saves it and the gift drafts inside it to your account. Packs you don&apos;t choose stay here, untouched. Nothing is purchased.</p>
          <ul className="mt-2 divide-y divide-plum/10 text-sm">
            {guestPacks.map((p) => (
              <li key={p.id}><label className="flex min-h-12 cursor-pointer items-center gap-3 py-1">
                <input type="checkbox" checked={!!packPick[p.id]} onChange={(e) => setPackPick({ ...packPick, [p.id]: e.target.checked })} className="h-5 w-5 accent-[var(--color-plum)]" />
                <span className="min-w-0 flex-1 truncate"><strong className="font-medium">{p.name}</strong> <span className="text-charcoal/75">· {p.slots.filter((s) => s.draftId).length} of 3 gifts started · {new Date(p.updatedAt).toLocaleDateString()}</span></span>
              </label></li>
            ))}
          </ul>
          <button type="button" onClick={runPacks} disabled={busy || chosenPacks.length === 0} data-testid="guest-pack-save" className="btn btn-primary mt-3 !min-h-11 text-sm disabled:opacity-50">{busy ? "Saving…" : `Save ${chosenPacks.length || ""} pack${chosenPacks.length === 1 ? "" : "s"} to my account`}</button>
        </div>
      )}
      {packRes && <p role="status" data-testid="guest-pack-result" className="mt-3 text-sm text-plum">{packRes.packs} pack{packRes.packs === 1 ? "" : "s"} saved ({packRes.gifts} gift{packRes.gifts === 1 ? "" : "s"}){packRes.conflicts ? `, ${packRes.conflicts} gift${packRes.conflicts === 1 ? "" : "s"} differ from a newer version in your account and were not overwritten` : ""}{packRes.failed ? `, ${packRes.failed} could not be saved yet. They are still on this device; try again.` : "."}</p>}
      {err && <p role="alert" className="mt-3 text-sm text-red-700">{err}</p>}
      {res && <p role="status" className="mt-3 text-sm text-plum">{res.imported} saved{res.alreadyInCloud ? `, ${res.alreadyInCloud} already in your account` : ""}{res.conflicts ? `, ${res.conflicts} differ from a newer version in your account (nothing overwritten)` : ""}{res.failed ? `, ${res.failed} could not be saved yet (still on this device)` : ""}.</p>}
    </section>
  );
}
