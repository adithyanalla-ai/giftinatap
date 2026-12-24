"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Notice } from "@/components/shell/AppShell";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { CAPABILITY_LABELS, publicCapabilities } from "@/lib/config";
import { deleteDraft, duplicateDraft, listDrafts, renameDraft, setDraftStatus, type DraftMeta } from "@/lib/storage/drafts";
import { getTemplate } from "@/lib/templates/registry";
import { CloudGifts } from "@/components/gifts/CloudGifts";
import { PackCover } from "@/components/catalog/PackCover";
import { getPack } from "@/lib/catalog/packs";
import { STATUS_LABEL, deletePackDraft, listPackDrafts, packProgress, setPackStatus, slotStatus, type PackDraft } from "@/lib/storage/packs";

type Tab = "all" | "individual" | "packs" | "drafts" | "published" | "archived";
const TABS: { id: Tab; label: string }[] = [{ id: "all", label: "All" }, { id: "individual", label: "Individual gifts" }, { id: "packs", label: "Gift packs" }, { id: "drafts", label: "Drafts" }, { id: "archived", label: "Archived" }, { id: "published", label: "Published" }];

export function MyGifts() {
  const [tab, setTab] = useState<Tab>("all");
  const [drafts, setDrafts] = useState<DraftMeta[] | null>(null);
  const [del, setDel] = useState<DraftMeta | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [nameVal, setNameVal] = useState("");
  const [msg, setMsg] = useState("");
  const [packs, setPacks] = useState<PackDraft[]>([]);
  const [delPack, setDelPack] = useState<PackDraft | null>(null);
  const refresh = useCallback(() => { setDrafts(listDrafts()); setPacks(listPackDrafts()); }, []);
  useEffect(() => { refresh(); const t = new URLSearchParams(window.location.search).get("tab"); if (t && TABS.some((x) => x.id === t)) setTab(t as Tab); }, [refresh]);
  // Gift drafts that belong to a pack workspace are shown inside their pack card, not as separate individual drafts.
  const packLinked = new Set(packs.flatMap((p) => p.slots.flatMap((x) => (x.draftId ? [x.draftId] : []))));
  const caps = publicCapabilities();

  const indiv = (drafts ?? []).filter((d) => !packLinked.has(d.id));
  const matchesStatus = (st: "draft" | "archived") => (tab === "archived" ? st === "archived" : tab === "drafts" ? st === "draft" : true);
  const showIndividual = tab === "all" || tab === "individual" || tab === "drafts" || tab === "archived";
  const showPacks = tab === "all" || tab === "packs" || tab === "drafts" || tab === "archived";
  const shown = showIndividual ? indiv.filter((d) => matchesStatus(d.status)) : [];
  const shownPacks = showPacks ? packs.filter((p) => matchesStatus(p.status)) : [];
  const count = (id: Tab) => id === "individual" ? indiv.length : id === "packs" ? packs.length : id === "drafts" ? indiv.filter((d) => d.status === "draft").length + packs.filter((p) => p.status === "draft").length : id === "archived" ? indiv.filter((d) => d.status === "archived").length + packs.filter((p) => p.status === "archived").length : indiv.length + packs.length;

  return (
    <div>
      <h1 className="text-4xl font-medium text-midnight">My gifts</h1>
      <p className="mt-2 text-charcoal/75">Individual gift drafts and gift pack drafts. Drafts start on this device; when you are signed in they are also saved to your account. None of them is a purchase.</p>
      <div className="mt-5 space-y-3">
        <Notice title="Drafts on this device">{caps.database ? "These drafts and their photos live in this browser. Gifts saved to your account are listed below them and sync across devices. Clearing site data removes only the copies on this device." : "Your drafts and their photos live in this browser. They are not synced to other devices and are not uploaded anywhere. Clearing site data removes them. Cloud saving will appear here once accounts are switched on."}</Notice>
      </div>

      <div role="tablist" aria-label="Gift status" className="mt-6 flex gap-1 overflow-x-auto border-b border-plum/10">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`min-h-12 shrink-0 px-4 text-sm ${tab === t.id ? "border-b-2 border-plum font-medium text-plum" : "text-charcoal/75"}`}>
            {t.label}{drafts && t.id !== "published" ? <span className="ml-1.5 text-xs">({count(t.id)})</span> : null}
          </button>
        ))}
      </div>

      <p role="status" className="sr-only">{msg}</p>
      {msg && <p aria-hidden className="mt-3 text-sm text-plum">{msg}</p>}

      <div className="mt-6" role="tabpanel">
        {drafts === null ? (
          <div className="space-y-3" aria-busy aria-label="Loading drafts">{[0, 1].map((i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-lavender/30" />)}</div>
        ) : tab === "published" ? (
          <EmptyState title="No published gifts yet" body={`${CAPABILITY_LABELS.publishing} are not switched on yet, so nothing has been published. Published gifts, their share links and recipient responses will be listed here.`} action={{ href: "/#collection", label: "Explore gifts" }} />
        ) : shown.length === 0 && shownPacks.length === 0 ? (
          tab === "packs"
            ? <EmptyState title="No gift pack drafts yet" body="Choose a Signature Gift Pack to prepare three gifts at your own pace. Pack drafts are saved on this device and are not purchases." action={{ href: "/#packs", label: "Explore gift packs" }} />
            : <EmptyState title={tab === "archived" ? "Nothing archived" : "No drafts yet"} body={tab === "archived" ? "Archived drafts stay here until you restore or delete them." : "Choose an experience and start personalising. Your draft appears here automatically."} action={{ href: "/#collection", label: "Choose an experience" }} />
        ) : (
          <>
          {shownPacks.length > 0 && (
            <ul className="mb-4 grid gap-4 lg:grid-cols-2" aria-label="Gift pack drafts">
              {shownPacks.map((p) => {
                const pack = getPack(p.packId)!; const prog = packProgress(p);
                return (
                  <li key={p.id} data-testid="pack-draft-card" className="flex flex-col gap-4 rounded-3xl border border-plum/15 bg-white p-4 shadow-soft sm:flex-row">
                    <div className="sm:w-48 sm:shrink-0"><PackCover pack={pack} sizes="(min-width:640px) 192px, 90vw" /></div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2"><h2 className="text-xl font-medium text-midnight">{p.name}</h2><span className="rounded-full bg-lavender/50 px-3 py-0.5 text-xs text-plum">{p.status === "archived" ? "Archived pack draft" : "Local pack draft"}</span></div>
                      <p className="mt-1 text-sm text-charcoal/75">Not purchased · {prog.ready} of 3 gifts ready · edited {new Date(p.updatedAt).toLocaleDateString()}</p>
                      <ul className="mt-2 space-y-1 text-sm">
                        {p.slots.map((x) => { const t = getTemplate(x.templateId)!; const st = slotStatus(x); return (
                          <li key={x.slot} className="flex flex-wrap items-center justify-between gap-2"><span>{t.name} <span className="text-charcoal/75">— {STATUS_LABEL[st]}</span></span><Link href={`/preview/${t.slug}`} className="text-plum underline-offset-4 hover:underline">Preview<span className="sr-only"> {t.name}</span></Link></li>
                        ); })}
                      </ul>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Link href={`/create/pack/${pack.slug}?p=${p.id}`} className="btn btn-primary !min-h-11 !px-4 !py-1.5 text-sm">Continue preparing</Link>
                      </div>
                      <div className="mt-1 flex gap-x-4 text-sm text-plum">
                        <button type="button" className="min-h-11 underline-offset-4 hover:underline" onClick={() => { setPackStatus(p.id, p.status === "archived" ? "draft" : "archived"); refresh(); setMsg(p.status === "archived" ? "Pack restored." : "Pack archived."); }}>{p.status === "archived" ? "Restore" : "Archive"}</button>
                        <button type="button" className="min-h-11 text-[#9b2c3f] underline-offset-4 hover:underline" onClick={() => setDelPack(p)}>Delete</button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <ul className="grid gap-4 sm:grid-cols-2">
            {shown.map((d) => {
              const t = getTemplate(d.templateId);
              return (
                <li key={d.id} className="flex flex-col rounded-3xl border border-plum/15 bg-white p-5 shadow-soft">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      {renaming === d.id ? (
                        <form onSubmit={(e) => { e.preventDefault(); if (renameDraft(d.id, nameVal)) { setRenaming(null); refresh(); setMsg("Renamed."); } }} className="flex gap-2">
                          <label className="sr-only" htmlFor={`rn-${d.id}`}>Draft name</label>
                          <input id={`rn-${d.id}`} autoFocus value={nameVal} onChange={(e) => setNameVal(e.target.value)} maxLength={80} className="h-11 min-w-0 flex-1 rounded-xl border border-plum/25 px-3 text-base" />
                          <button className="btn btn-primary !min-h-11 !px-4 !py-1 text-sm">Save</button>
                        </form>
                      ) : <h2 className="truncate text-xl font-medium text-midnight">{d.name}</h2>}
                      <p className="mt-1 text-sm text-charcoal/75">{t?.name ?? d.templateId} · edited {new Date(d.updatedAt).toLocaleDateString()}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-lavender/50 px-3 py-1 text-xs text-plum">{d.status === "archived" ? "Archived" : "Draft"}</span>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-x-1 gap-y-1 text-sm">
                    <Link href={`/create/${d.templateId}?d=${d.id}`} className="btn btn-primary !min-h-11 !px-4 !py-1.5 text-sm">Edit</Link>
                    <Link href={`/preview/${t?.slug ?? d.templateId}?draft=${d.id}`} className="btn btn-ghost !min-h-11 !px-4 !py-1.5 text-sm">Preview</Link>
                    <Link href={`/gifts/${d.id}`} className="btn btn-ghost !min-h-11 !px-4 !py-1.5 text-sm">Details</Link>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 text-sm text-plum">
                    <button type="button" className="min-h-11 underline-offset-4 hover:underline" onClick={async () => { const id = await duplicateDraft(d.id); refresh(); setMsg(id ? "Draft duplicated." : "Could not duplicate that draft."); }}>Duplicate</button>
                    <button type="button" className="min-h-11 underline-offset-4 hover:underline" onClick={() => { setRenaming(d.id); setNameVal(d.name); }}>Rename</button>
                    <button type="button" className="min-h-11 underline-offset-4 hover:underline" onClick={() => { setDraftStatus(d.id, d.status === "archived" ? "draft" : "archived"); refresh(); setMsg(d.status === "archived" ? "Restored." : "Archived."); }}>{d.status === "archived" ? "Restore" : "Archive"}</button>
                    <button type="button" className="min-h-11 text-[#9b2c3f] underline-offset-4 hover:underline" onClick={() => setDel(d)}>Delete</button>
                  </div>
                </li>
              );
            })}
          </ul>
          </>
        )}
      </div>
      <CloudGifts tab={tab} />
      <ConfirmDialog open={!!delPack} title="Delete this pack draft?" body={`“${delPack?.name ?? ""}” and the three gift drafts inside it, with their photos, will be removed from this device. This cannot be undone.`} confirmLabel="Delete pack draft" danger onCancel={() => setDelPack(null)} onConfirm={async () => { if (delPack) { await deletePackDraft(delPack.id); setDelPack(null); refresh(); setMsg("Pack draft deleted."); } }} />
      <ConfirmDialog open={!!del} title="Delete this draft?" body={`“${del?.name ?? ""}” and its photos will be removed from this device. This cannot be undone.`} confirmLabel="Delete draft" danger onCancel={() => setDel(null)} onConfirm={async () => { if (del) { await deleteDraft(del.id); setDel(null); refresh(); setMsg("Draft deleted."); } }} />
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: { href: string; label: string } }) {
  return (
    <div className="rounded-3xl border border-dashed border-plum/25 bg-white/60 px-6 py-12 text-center">
      <h2 className="text-2xl font-medium text-midnight">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-charcoal/80">{body}</p>
      {action && <Link href={action.href} className="btn btn-primary mt-6">{action.label}</Link>}
    </div>
  );
}
