"use client";
import { useEffect, useRef, useState } from "react";
import { AuthFailure, authService } from "@/lib/auth";
import { formatBytes } from "@/lib/media/limits";

interface Summary { gifts: number; published: number; packs: number; media: { count: number; bytes: number }; orders: number }

/**
 * Explicit account deletion. It first asks the server what the account holds, states exactly what will be removed, refuses when order
 * records must be kept, requires a separate agreement to unpublish live gifts, and requires typing DELETE.
 */
export function DeleteAccountPanel({ onDeleted }: { onDeleted: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [s, setS] = useState<Summary | null>(null);
  const [err, setErr] = useState("");
  const [typed, setTyped] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);

  const start = async () => {
    setErr(""); setS(null); setTyped(""); setAgree(false); setOpen(true);
    try {
      const r = await fetch("/api/account/delete", { cache: "no-store" });
      const j = (await r.json()) as Summary & { ok: boolean; message?: string };
      if (!r.ok || !j.ok) setErr(j.message ?? "We couldn't check your account. Please try again."); else setS(j);
    } catch { setErr("We couldn't reach the server. Please try again."); }
  };
  const confirm = async () => {
    setBusy(true); setErr("");
    try { await authService.deleteAccount({ unpublish: agree }); setOpen(false); onDeleted(); }
    catch (e) { setErr(e instanceof AuthFailure ? e.message : "We couldn't delete the account."); }
    finally { setBusy(false); }
  };
  const blocked = !!s && s.orders > 0;
  const needsAgree = !!s && s.published > 0;
  const ready = !!s && !blocked && typed === "DELETE" && (!needsAgree || agree) && !busy;

  return (
    <section className="mt-6 rounded-3xl border border-[#9b2c3f]/25 bg-white p-6" aria-labelledby="del-h">
      <h2 id="del-h" className="text-xl font-medium">Delete account</h2>
      <p className="mt-1 text-sm text-charcoal/80">Permanently removes your profile, saved drafts, pack workspaces and every photo, video and recording in your account. Published gifts must be unpublished first. This cannot be undone.</p>
      <button type="button" onClick={start} className="btn btn-ghost mt-4 !min-h-11 text-sm !text-[#9b2c3f]">Delete my account…</button>
      <dialog ref={ref} aria-labelledby="del-t" onCancel={(e) => { e.preventDefault(); if (!busy) setOpen(false); }} className="m-auto w-[min(92vw,30rem)] rounded-3xl bg-ivory p-6 text-midnight shadow-object backdrop:bg-midnight/60">
        <h2 id="del-t" className="text-xl font-medium">Delete your account?</h2>
        {!s && !err && <p role="status" className="mt-3 text-sm text-charcoal/80">Checking what is in your account…</p>}
        {err && <p role="alert" className="mt-3 text-sm text-[#9b2c3f]">{err}</p>}
        {s && blocked && <p role="alert" className="mt-3 text-sm text-charcoal/85">This account has {s.orders} order record{s.orders === 1 ? "" : "s"} that we are required to keep, so it can&apos;t be deleted automatically. Nothing has been deleted. Please contact support to close it; you can still delete individual drafts, gifts and media yourself.</p>}
        {s && !blocked && (
          <div className="mt-3 text-sm text-charcoal/85">
            <p>This will permanently delete:</p>
            <ul className="mt-2 list-disc space-y-1 pl-5" data-testid="delete-summary">
              <li>{s.gifts} gift{s.gifts === 1 ? "" : "s"} and drafts{s.packs ? `, including ${s.packs} pack workspace${s.packs === 1 ? "" : "s"}` : ""}</li>
              <li>{s.media.count} item{s.media.count === 1 ? "" : "s"} in My Media ({formatBytes(s.media.bytes)}) and photos stored inside gifts</li>
              <li>your profile and sign-in. All devices are signed out.</li>
            </ul>
            <p className="mt-2 text-xs text-charcoal/75">Files are removed from private storage shortly after the account row is deleted. Copies on your own devices are not affected.</p>
            {needsAgree && <label className="mt-3 flex items-start gap-2"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 h-5 w-5 accent-[var(--color-plum)]" /><span><strong>{s.published} published gift{s.published === 1 ? " is" : "s are"} live.</strong> I understand their links will stop working and the media they show will be deleted.</span></label>}
            <label htmlFor="del-type" className="mt-4 block font-medium">Type DELETE to confirm</label>
            <input id="del-type" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" className="mt-1 h-11 w-full rounded-xl border border-plum/25 px-3 text-base" />
          </div>
        )}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" autoFocus onClick={() => setOpen(false)} disabled={busy} className="btn btn-ghost !min-h-11 !px-5 !py-2 text-sm">Cancel</button>
          {s && !blocked && <button type="button" onClick={confirm} disabled={!ready} className="btn !min-h-11 !bg-[#9b2c3f] !px-5 !py-2 text-sm text-white disabled:opacity-50">{busy ? "Deleting…" : "Delete account"}</button>}
        </div>
      </dialog>
    </section>
  );
}
