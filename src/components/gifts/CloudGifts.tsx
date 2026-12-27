"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Notice } from "@/components/shell/AppShell";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { authService } from "@/lib/auth";
import { cloudDeps } from "@/lib/cloud/client";
import { CloudError } from "@/lib/cloud/errors";
import { createCloudGift, deleteCloudGift, listCloudGifts, renameCloudGift, setCloudStatus, type CloudGift } from "@/lib/cloud/gifts";
import { removeObjects } from "@/lib/cloud/media";
import { deleteCloudPack, listCloudPacks, pullCloudPack, setPackArchived, type CloudPack } from "@/lib/cloud/packs";
import { pullCloudGift, unlink, localIdForGift } from "@/lib/cloud/sync";
import { getPack } from "@/lib/catalog/packs";
import { getTemplate } from "@/lib/templates/registry";
import { Thumb } from "@/components/catalog/Thumb";
import { publicCapabilities } from "@/lib/config";
import { giftUrl } from "@/lib/publish-link";
import { SharePanel } from "./SharePanel";
import { ResponsesPanel } from "./ResponsesPanel";

const RSVP_TEMPLATES = new Set(["royal-vows", "sacred-beginnings", "secret-celebration"]);

export interface Library { q: string; sort: "recent" | "oldest" | "name" }
type Tab = "all" | "individual" | "packs" | "drafts" | "published" | "archived";
const LABEL: Record<CloudGift["status"], string> = { draft: "Draft", published: "Published", unpublished: "Unpublished", archived: "Archived" };
const msgOf = (e: unknown) => (e instanceof CloudError ? e.message : e instanceof Error && e.message ? e.message : "Something went wrong. Please try again.");

/** Gifts and pack workspaces saved in the customer's account, read through their own session (row-level security applies). */
export function CloudGifts({ tab, packLinkedIds, lib = { q: "", sort: "recent" }, onLoaded }: { tab: Tab; packLinkedIds?: Set<string>; lib?: Library; onLoaded?: (gifts: CloudGift[], packs: CloudPack[]) => void }) {
  const [state, setState] = useState<"off" | "out" | "loading" | "ready" | "error">("off");
  const [gifts, setGifts] = useState<CloudGift[]>([]);
  const [packs, setPacks] = useState<CloudPack[]>([]);
  const [msg, setMsg] = useState("");
  const [del, setDel] = useState<CloudGift | null>(null);
  const [delPack, setDelPack] = useState<CloudPack | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [nameVal, setNameVal] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<{ id: string; what: "share" | "replies" } | null>(null);
  const [unpub, setUnpub] = useState<CloudGift | null>(null);

  const load = useCallback(async () => {
    const d = cloudDeps({ storage: false });
    if (!d) return setState("off");
    if (!(await authService.session())) return setState("out");
    setState("loading");
    try { const [g, p] = await Promise.all([listCloudGifts(d.db), listCloudPacks(d.db)]); setGifts(g); setPacks(p); setState("ready"); onLoaded?.(g, p); }
    catch (e) { setMsg(msgOf(e)); setState("error"); }
  }, [onLoaded]);
  useEffect(() => { void load(); }, [load]);

  const act = async (id: string, label: string, fn: () => Promise<void>) => {
    setBusy(id); setMsg("");
    try { await fn(); setMsg(label); await load(); } catch (e) { setMsg(msgOf(e)); } finally { setBusy(null); }
  };
  const db = () => cloudDeps({ storage: false })!.db;

  if (state === "off") return null;
  if (state === "out") return <div className="mt-6"><Notice title="Sign in to see your account gifts"><Link href="/account/sign-in?next=/gifts" className="text-plum underline">Sign in</Link> to keep gifts in your account and open them on any device.</Notice></div>;
  if (state === "loading") return <div className="mt-6 h-24 animate-pulse rounded-2xl bg-lavender/30" aria-busy aria-label="Loading your account gifts" />;
  if (state === "error") return <div className="mt-6"><Notice title="Couldn't load your account gifts">{msg} <button type="button" className="text-plum underline" onClick={() => void load()}>Try again</button></Notice></div>;

  const inTab = (g: CloudGift) =>
    tab === "published" ? g.status === "published" || g.status === "unpublished"
    : tab === "archived" ? g.status === "archived"
    : tab === "drafts" ? g.status === "draft"
    : tab === "packs" ? false
    : g.status !== "archived" || tab === "all";
  const linked = packLinkedIds ?? new Set<string>();
  const packGiftIds = new Set(packs.flatMap((p) => p.slots.map((s) => s.giftId)));
  const qn = lib.q.trim().toLowerCase();
  const ts = (g: CloudGift) => Date.parse(g.updatedAt);
  const shown = gifts.filter((g) => !packGiftIds.has(g.id) && inTab(g) && (!qn || g.name.toLowerCase().includes(qn) || (getTemplate(g.templateId)?.name ?? "").toLowerCase().includes(qn)))
    .sort((a, b) => lib.sort === "name" ? a.name.localeCompare(b.name) : lib.sort === "oldest" ? ts(a) - ts(b) : ts(b) - ts(a));
  const showPacks = tab === "all" || tab === "packs" || tab === "drafts" || tab === "archived";
  const packsShown = packs.filter((p) => (tab === "archived" ? !!p.archivedAt : !p.archivedAt));
  void linked;

  return (
    <section className="mt-6" aria-label="Saved in your account">
      <h2 className="text-2xl font-medium text-midnight">Saved to your account</h2>
      <p role="status" className="mt-1 text-sm text-plum">{msg}</p>
      {shown.length === 0 && (!showPacks || packsShown.length === 0) && <p className="mt-3 rounded-2xl border border-dashed border-plum/25 bg-white/60 p-5 text-sm text-charcoal/80">{tab === "published" ? "Nothing is published yet. A gift is published from its page once your account holds a publish credit for it." : "Nothing here yet. Gifts you save while signed in appear here on every device."}</p>}
      {showPacks && packsShown.length > 0 && (
        <ul className="mt-3 grid gap-4 lg:grid-cols-2" aria-label="Gift pack workspaces in your account">
          {packsShown.map((p) => (
            <li key={p.id} className="rounded-3xl border border-plum/15 bg-white p-5 shadow-soft">
              <h3 className="text-xl font-medium text-midnight">{p.name}</h3>
              <p className="mt-1 text-sm text-charcoal/75">{getPack(p.packId)?.name ?? "Gift pack"} · not purchased · {p.slots.filter((s) => s.hasContent).length} of 3 gifts started</p>
              <div className="mt-3 flex flex-wrap gap-2 text-sm">
                <button type="button" disabled={busy === p.id} className="btn btn-primary !min-h-11 !px-4 !py-1.5 text-sm" onClick={() => act(p.id, "Pack opened on this device.", async () => { const l = await pullCloudPack(db(), p.id); window.location.assign(`/create/pack/${getPack(p.packId)!.slug}?p=${l.id}`); })}>Open on this device</button>
                <button type="button" disabled={busy === p.id} data-testid="pack-archive" className="min-h-11 px-2 text-plum underline-offset-4 hover:underline" onClick={() => act(p.id, p.archivedAt ? "Pack restored." : "Pack archived. Its gifts are untouched.", () => setPackArchived(db(), p.id, !p.archivedAt))}>{p.archivedAt ? "Restore" : "Archive"}</button>
                <button type="button" className="min-h-11 px-2 text-[#9b2c3f] underline-offset-4 hover:underline" onClick={() => setDelPack(p)}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <ul className="mt-3 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((g) => {
          const t = getTemplate(g.templateId);
          const local = typeof window !== "undefined" ? localIdForGift(g.id) : null;
          const editable = g.status !== "published";
          return (
            <li key={g.id} data-testid="cloud-gift-card" className="flex flex-col overflow-hidden rounded-3xl border border-plum/15 bg-white shadow-soft">
              {t && <div className="relative"><Thumb template={t} sizes="(min-width:640px) 45vw, 92vw" /><span className="absolute left-3 top-3 rounded-full bg-ivory/95 px-3 py-1 text-xs font-medium text-plum shadow-sm">{LABEL[g.status]}</span></div>}
              <div className="flex flex-1 flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  {renaming === g.id ? (
                    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setRenaming(null); void act(g.id, "Renamed.", async () => { const r = await renameCloudGift(db(), g, nameVal.trim()); if (!r.ok) throw new CloudError(r.reason === "locked" ? "locked" : "conflict"); }); }}>
                      <label className="sr-only" htmlFor={`crn-${g.id}`}>Gift name</label>
                      <input id={`crn-${g.id}`} autoFocus value={nameVal} onChange={(e) => setNameVal(e.target.value)} maxLength={80} className="h-11 min-w-0 flex-1 rounded-xl border border-plum/25 px-3 text-base" />
                      <button className="btn btn-primary !min-h-11 !px-4 !py-1 text-sm">Save</button>
                    </form>
                  ) : <h3 className="truncate text-xl font-medium text-midnight">{g.name}</h3>}
                  <p className="mt-1 text-sm text-charcoal/75">{t?.name ?? g.templateId} · edited {new Date(g.updatedAt).toLocaleDateString()}{local ? " · on this device" : ""}</p>
                </div>
              </div>
              {(g.status === "published" || g.status === "unpublished") && (
                <p className="mt-2 text-sm text-charcoal/80" data-testid="publish-facts">
                  {g.templateId && <span>Recipient: {g.content.recipientName || "not set"}</span>}
                  {g.publishedAt && <span> · published {new Date(g.publishedAt).toLocaleDateString()}</span>}
                  {g.status === "unpublished" && <span> · link is switched off</span>}
                </p>
              )}
              {g.status === "published" && g.slug && <p className="mt-2 break-all text-sm">Link: <a className="text-plum underline" target="_blank" rel="noopener noreferrer" href={giftUrl(g.slug) ?? `/g/${g.slug}`}>{giftUrl(g.slug) ?? `/g/${g.slug}`}</a></p>}
              <div className="mt-4 flex flex-wrap gap-1 text-sm">
                {editable && <button type="button" disabled={busy === g.id} className="btn btn-primary !min-h-11 !px-4 !py-1.5 text-sm" onClick={() => act(g.id, "Opened on this device.", async () => { const l = await pullCloudGift(db(), g.id); window.location.assign(`/create/${g.templateId}?d=${l}`); })}>Continue Editing</button>}
                {g.status === "draft" && local && publicCapabilities().publishing && <Link href={`/gifts/${local}`} data-testid="cloud-publish" className="btn btn-ghost !min-h-11 !px-4 !py-1.5 text-sm">Publish</Link>}
                {g.status === "published" && g.slug && <a href={giftUrl(g.slug) ?? `/g/${g.slug}`} target="_blank" rel="noopener noreferrer" className="btn btn-primary !min-h-11 !px-4 !py-1.5 text-sm">Open</a>}
                {g.status === "published" && g.slug && <button type="button" aria-expanded={open?.id === g.id && open.what === "share"} className="btn btn-ghost !min-h-11 !px-4 !py-1.5 text-sm" onClick={() => setOpen(open?.id === g.id && open.what === "share" ? null : { id: g.id, what: "share" })}>Share</button>}
                {g.status === "published" && RSVP_TEMPLATES.has(g.templateId) && <button type="button" aria-expanded={open?.id === g.id && open.what === "replies"} className="btn btn-ghost !min-h-11 !px-4 !py-1.5 text-sm" onClick={() => setOpen(open?.id === g.id && open.what === "replies" ? null : { id: g.id, what: "replies" })}>Replies</button>}
                {g.status === "published" && <button type="button" disabled={busy === g.id} className="btn btn-ghost !min-h-11 !px-4 !py-1.5 text-sm" onClick={() => setUnpub(g)}>Unpublish</button>}
                {g.status === "unpublished" && <button type="button" disabled={busy === g.id} data-testid="republish" className="btn btn-gold !min-h-11 !px-4 !py-1.5 text-sm" onClick={() => act(g.id, "Republished with the same link.", async () => { const r = await fetch(`/api/gifts/${g.id}/publish`, { method: "POST" }); const j = (await r.json().catch(() => ({}))) as { ok?: boolean; message?: string }; if (!r.ok || !j.ok) throw new Error(j.message ?? "We couldn't republish this gift."); })}>Republish</button>}
              </div>
              {open?.id === g.id && open.what === "share" && g.slug && giftUrl(g.slug) && <div className="mt-3"><SharePanel url={giftUrl(g.slug)!} title={g.name} recipient={g.content.recipientName} /></div>}
              {open?.id === g.id && open.what === "replies" && <ResponsesPanel giftId={g.id} giftName={g.name} />}
              <div className="mt-2 flex flex-wrap gap-x-4 text-sm text-plum">
                {editable && <button type="button" className="min-h-11 underline-offset-4 hover:underline" onClick={() => { setRenaming(g.id); setNameVal(g.name); }}>Rename</button>}
                {editable && <button type="button" className="min-h-11 underline-offset-4 hover:underline" onClick={() => act(g.id, "Duplicated.", async () => { await createCloudGift(db(), { templateId: g.templateId, name: `${g.name} (copy)`.slice(0, 80), content: g.content, clientDraftId: `dup-${crypto.randomUUID()}` }); })}>Duplicate</button>}
                {editable && g.status !== "unpublished" && <button type="button" className="min-h-11 underline-offset-4 hover:underline" onClick={() => act(g.id, g.status === "archived" ? "Restored." : "Archived.", () => setCloudStatus(db(), g.id, g.status === "archived" ? "draft" : "archived"))}>{g.status === "archived" ? "Restore" : "Archive"}</button>}
                {editable && <button type="button" className="min-h-11 text-[#9b2c3f] underline-offset-4 hover:underline" onClick={() => setDel(g)}>Delete</button>}
              </div>
              </div>
            </li>
          );
        })}
      </ul>
      <ConfirmDialog open={!!unpub} title="Unpublish this gift?" body={`The link for “${unpub?.name ?? ""}” will stop showing the gift and its media straight away. You can republish it later with the same link.`} confirmLabel="Unpublish" onCancel={() => setUnpub(null)} onConfirm={async () => { const g = unpub; setUnpub(null); if (g) await act(g.id, "Unpublished. The link no longer shows the gift.", async () => { const r = await fetch(`/api/gifts/${g.id}/unpublish`, { method: "POST" }); if (!r.ok) throw new CloudError("unavailable"); }); }} />
      <ConfirmDialog open={!!del} title="Delete this gift from your account?" body={`“${del?.name ?? ""}” and its photographs will be permanently removed from your account. A copy on a device stays there. This cannot be undone.`} confirmLabel="Delete gift" danger onCancel={() => setDel(null)} onConfirm={async () => { const g = del; setDel(null); if (g) await act(g.id, "Deleted.", async () => { await deleteCloudGift(db(), g.id, removeObjects(db())); const l = localIdForGift(g.id); if (l) unlink(l); }); }} />
      <ConfirmDialog open={!!delPack} title="Delete this pack workspace?" body={`“${delPack?.name ?? ""}” and its three gifts with their photographs will be permanently removed from your account. This cannot be undone.`} confirmLabel="Delete pack" danger onCancel={() => setDelPack(null)} onConfirm={async () => { const p = delPack; setDelPack(null); if (p) await act(p.id, "Pack deleted.", () => deleteCloudPack(db(), p.id)); }} />
    </section>
  );
}
