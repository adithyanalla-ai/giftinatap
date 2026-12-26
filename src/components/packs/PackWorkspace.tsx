"use client";
import { ViewerReady, useAccount } from "@/components/account/AccountProvider";
import { cloudDeps } from "@/lib/cloud/client";
import { CloudError } from "@/lib/cloud/errors";
import { pushPackDraft } from "@/lib/cloud/packs";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PackCover } from "@/components/catalog/PackCover";
import { Thumb } from "@/components/catalog/Thumb";
import { EnquiryDialog } from "@/components/forms/EnquiryDialog";
import { AppShell, Notice } from "@/components/shell/AppShell";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { getPack, packSavingsPaise, packValuePaise } from "@/lib/catalog/packs";
import { displayPricePaise, formatInr } from "@/lib/pricing";
import { getTemplate } from "@/lib/templates/registry";
import {
  STATUS_LABEL, activePackDraftFor, applyNamesToSlots, createPackDraft, deletePackDraft, getPackDraft, packProgress, renamePackDraft,
  slotStatus, slotsWithDifferentNames, type PackDraft, type SlotStatus,
} from "@/lib/storage/packs";

const CHIP: Record<SlotStatus, string> = { "not-started": "bg-charcoal/10 text-charcoal/85", "in-progress": "bg-peach/50 text-[#7a3b1f]", ready: "bg-[#d9f0e3] text-[#1d5a37]" };

function PackWorkspaceInner({ packId }: { packId: string }) {
  return <Suspense fallback={<AppShell wide><div className="h-40 animate-pulse rounded-2xl bg-lavender/30" aria-busy /></AppShell>}><Inner packId={packId} /></Suspense>;
}

function Inner({ packId }: { packId: string }) {
  const pack = getPack(packId)!;
  const router = useRouter();
  const params = useSearchParams();
  const [draft, setDraft] = useState<PackDraft | null>(null);
  const [failed, setFailed] = useState(false);
  const [, bump] = useState(0);
  const [del, setDel] = useState(false);
  const [rename, setRename] = useState("");
  const [rec, setRec] = useState(""); const [snd, setSnd] = useState("");
  const [confirmApply, setConfirmApply] = useState(false);
  const [msg, setMsg] = useState("");
  const wanted = params.get("p");
  const { status: acct } = useAccount();
  const cloudOn = acct === "signed-in" && !!cloudDeps({ storage: false });
  // Honest save state: "saved" appears only after the server confirmed the workspace and every gift link write.
  const [cloud, setCloud] = useState<{ kind: "idle" | "saving" | "saved" | "failed"; text?: string; at?: number }>({ kind: "idle" });
  const saveToAccount = useCallback(async (id: string) => {
    const d = cloudDeps(); if (!d) return;
    setCloud({ kind: "saving" });
    try {
      const r = await pushPackDraft(d, id);
      setCloud(r.conflicts ? { kind: "failed", text: `${r.conflicts} gift${r.conflicts === 1 ? " differs" : "s differ"} from a newer version in your account, so ${r.conflicts === 1 ? "it was" : "they were"} not overwritten. Open that gift to choose which version to keep.` } : { kind: "saved", at: Date.now() });
    } catch (e) {
      setCloud({ kind: "failed", text: e instanceof CloudError ? e.message : "We couldn't reach your account. Your pack is safe on this device." });
    }
  }, []);

  // Resume the requested/active draft; create one only if none exists (opening the same pack twice never duplicates).
  useEffect(() => {
    const d = (wanted && getPackDraft(wanted)?.packId === pack.id ? getPackDraft(wanted) : null) ?? activePackDraftFor(pack.id) ?? createPackDraft(pack.id);
    if (!d) { setFailed(true); return; }
    setDraft(d); setRename(d.name);
    if (wanted !== d.id) window.history.replaceState(null, "", `?p=${d.id}`);
  }, [pack.id, wanted]);
  const draftId = draft?.id;
  useEffect(() => { if (cloudOn && draftId) { const t = window.setTimeout(() => void saveToAccount(draftId), 600); return () => window.clearTimeout(t); } }, [cloudOn, draftId, saveToAccount]);
  const refresh = useCallback(() => { if (draft) { setDraft(getPackDraft(draft.id)); bump((n) => n + 1); } }, [draft]);

  if (failed) return <AppShell><Notice tone="warn" title="This browser blocked saving">Gift pack drafts need site storage. Enable it for this site and try again.</Notice></AppShell>;
  if (!draft) return <AppShell wide><div className="h-40 animate-pulse rounded-2xl bg-lavender/30" aria-busy aria-label="Loading your pack" /></AppShell>;

  const prog = packProgress(draft);
  const value = packValuePaise(pack), saving = packSavingsPaise(pack);
  const q = `p=${draft.id}`;
  const apply = (overwrite: boolean) => {
    const r = applyNamesToSlots(draft, rec.trim(), snd.trim(), overwrite);
    setMsg(`Applied to ${r.applied} gift${r.applied === 1 ? "" : "s"}${r.skipped ? `; ${r.skipped} with their own names were left unchanged` : ""}.`);
    setConfirmApply(false); refresh();
  };
  const startApply = () => { if (!rec.trim() || !snd.trim()) { setMsg("Enter both names first."); return; } if (slotsWithDifferentNames(draft, rec.trim(), snd.trim()).length) setConfirmApply(true); else apply(true); };

  return (
    <AppShell wide>
      <nav aria-label="Breadcrumb" className="text-sm text-charcoal/75"><Link href={`/packs/${pack.slug}`} className="text-plum underline-offset-4 hover:underline">← {pack.name}</Link></nav>
      <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_1.2fr] lg:items-start">
        <div>
          <PackCover pack={pack} sizes="(min-width:1024px) 440px, 92vw" priority />
          <div className="mt-4 rounded-3xl border border-plum/15 bg-white p-5">
            <h2 className="text-xl font-medium text-midnight">Overall preparation</h2>
            <div className="mt-3" role="progressbar" aria-valuemin={0} aria-valuemax={3} aria-valuenow={prog.ready} aria-label={`${prog.ready} of 3 gifts ready`}>
              <div className="h-2.5 overflow-hidden rounded-full bg-lavender/50"><div className="h-full rounded-full bg-plum transition-all" style={{ width: `${prog.percent}%` }} /></div>
            </div>
            <p className="mt-2 text-sm text-charcoal/80" data-testid="pack-progress">{prog.ready} of 3 ready · {prog.started} started</p>
            <dl className="mt-4 space-y-1.5 border-t border-plum/10 pt-3 text-sm">
              <div className="flex justify-between"><dt>Pack price</dt><dd className="font-medium text-plum">{formatInr(pack.pricePaise)}</dd></div>
              <div className="flex justify-between"><dt>Individual combined value</dt><dd><s>{formatInr(value)}</s></dd></div>
              <div className="flex justify-between"><dt>Saving</dt><dd>{formatInr(saving)}</dd></div>
            </dl>
            <Link href={`/create/pack/${pack.slug}/checkout?${q}`} className="btn btn-gold mt-4 w-full">Review pack checkout</Link>
            <p className="mt-2 text-xs text-charcoal/75">Online payment and publishing are not switched on. Nothing has been purchased.</p>
          </div>
        </div>

        <div>
          <p className="text-[0.78rem] font-medium uppercase tracking-[0.2em] text-plum/85">Gift pack workspace</p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-medium text-midnight sm:text-4xl">{draft.name}</h1>
          </div>
          <div className="mt-3"><Notice title="A draft, not a purchase">Your pack draft and its three gifts are always saved on this device. Nothing is charged or published, and you can leave and come back any time. Each gift is personalised separately.</Notice></div>
          {cloudOn && (
            <p data-testid="pack-cloud-status" role="status" className={`mt-3 rounded-xl px-4 py-2.5 text-sm ${cloud.kind === "failed" ? "bg-amber-50 text-amber-900" : "bg-lavender/30 text-charcoal/90"}`}>
              {cloud.kind === "saving" && "Saving this pack to your account…"}
              {cloud.kind === "saved" && `Saved to your account · ${new Date(cloud.at ?? Date.now()).toLocaleTimeString()}. Open it on any device you sign in on.`}
              {cloud.kind === "failed" && <>{cloud.text} <button type="button" className="text-plum underline" onClick={() => saveToAccount(draft.id)}>Try again</button></>}
              {cloud.kind === "idle" && "Not saved to your account yet."}
            </p>
          )}

          <ul className="mt-5 space-y-4">
            {draft.slots.map((s) => {
              const t = getTemplate(s.templateId)!; const st = slotStatus(s);
              const edit = s.draftId ? `/create/${t.id}?d=${s.draftId}&pack=${draft.id}&slot=${s.slot}` : `/create/${t.id}?new=1&pack=${draft.id}&slot=${s.slot}`;
              return (
                <li key={s.slot} data-testid="pack-slot" data-status={st} className="flex flex-col gap-4 overflow-hidden rounded-3xl border border-plum/15 bg-white p-3 shadow-soft sm:flex-row">
                  <div className="sm:w-52 sm:shrink-0"><div className="overflow-hidden rounded-2xl"><Thumb template={t} alt="" sizes="(min-width:640px) 208px, 90vw" /></div></div>
                  <div className="flex min-w-0 flex-1 flex-col px-1 pb-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-medium text-midnight">{t.name}</h2>
                      <span data-testid="slot-status" className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${CHIP[st]}`}>{STATUS_LABEL[st]}</span>
                    </div>
                    <p className="mt-1 text-sm text-charcoal/75">Sold individually for {formatInr(displayPricePaise(t.id)!)} · Gift {s.slot + 1} of 3</p>
                    <div className="mt-auto flex flex-wrap gap-2 pt-3">
                      <Link href={edit} className="btn btn-primary !min-h-11 !px-4 !py-2 text-sm">{st === "not-started" ? "Start personalising" : "Edit"}<span className="sr-only"> {t.name}</span></Link>
                      <Link href={`/preview/${t.slug}`} className="btn btn-ghost !min-h-11 !px-4 !py-2 text-sm">Preview<span className="sr-only"> {t.name}</span></Link>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          <details className="mt-5 rounded-3xl border border-plum/15 bg-white p-5">
            <summary className="cursor-pointer text-base font-medium text-midnight">Apply recipient details to all gifts</summary>
            <p className="mt-2 text-sm text-charcoal/80">Optional. Copies only the two names into the gifts. Gifts that already have different names are never changed without asking.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div><label htmlFor="ap-rec" className="text-sm font-medium">Recipient name</label><input id="ap-rec" value={rec} maxLength={40} onChange={(e) => setRec(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-plum/25 px-3 text-sm" /></div>
              <div><label htmlFor="ap-snd" className="text-sm font-medium">Your name</label><input id="ap-snd" value={snd} maxLength={40} onChange={(e) => setSnd(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-plum/25 px-3 text-sm" /></div>
            </div>
            <button type="button" onClick={startApply} className="btn btn-ghost mt-3 !min-h-11 text-sm">Apply to all gifts</button>
            <p role="status" className="mt-2 text-sm text-plum">{msg}</p>
          </details>

          <details className="mt-3 rounded-3xl border border-plum/15 bg-white p-5">
            <summary className="cursor-pointer text-base font-medium text-midnight">Manage this pack draft</summary>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <div className="min-w-0 flex-1"><label htmlFor="pk-name" className="text-sm font-medium">Draft name</label><input id="pk-name" value={rename} maxLength={80} onChange={(e) => setRename(e.target.value)} onBlur={() => { if (renamePackDraft(draft.id, rename)) refresh(); }} className="mt-1 h-11 w-full rounded-xl border border-plum/25 px-3 text-sm" /></div>
              <button type="button" onClick={() => setDel(true)} className="btn btn-ghost !min-h-11 text-sm !text-[#9b2c3f]">Delete pack draft</button>
            </div>
          </details>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/gifts?tab=packs" className="btn btn-ghost">Continue later (find it in My gifts)</Link>
            <EnquiryDialog label="Get assistance with this pack" type="pack-enquiry" packId={pack.id} title={`Help with ${pack.name}`} intro="Only what you type here is sent. Your drafts, photos and letters are never included." className="btn btn-ghost" />
          </div>
        </div>
      </div>
      <ConfirmDialog open={del} title="Delete this pack draft?" body="This removes the pack draft and the three gift drafts inside it, including their photos, from this device. It cannot be undone." confirmLabel="Delete pack draft" danger onCancel={() => setDel(false)} onConfirm={async () => { await deletePackDraft(draft.id); router.push("/gifts?tab=packs"); }} />
      <ConfirmDialog open={confirmApply} title="Replace existing names?" body="Some gifts already have different names. Replacing will overwrite them. Cancel keeps every gift as it is." confirmLabel="Replace names" onCancel={() => setConfirmApply(false)} onConfirm={() => apply(true)} />
    </AppShell>
  );
}

/** Waits until it is known whose browser drafts may be opened, so another account's drafts are never flashed or loaded. */
export function PackWorkspace(props: Parameters<typeof PackWorkspaceInner>[0]) { return <ViewerReady><PackWorkspaceInner {...props} /></ViewerReady>; }
