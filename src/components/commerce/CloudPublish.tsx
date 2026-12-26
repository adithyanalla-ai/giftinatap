"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Notice } from "@/components/shell/AppShell";
import { authService } from "@/lib/auth";
import { cloudDeps } from "@/lib/cloud/client";
import { CloudError } from "@/lib/cloud/errors";
import { getLink, pushLocalDraft } from "@/lib/cloud/sync";
import type { TemplateId } from "@/lib/templates/types";

/**
 * Publishing from the customer's account. No payment happens here: the server publishes only when the account holds an available
 * publish credit (entitlement) for this experience, and says so plainly when it does not.
 */
export function CloudPublish({ templateId, localId, ready }: { templateId: TemplateId; localId: string | null; ready: boolean }) {
  const [me, setMe] = useState<boolean | null>(null);
  const [credits, setCredits] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const d = cloudDeps(); if (!d) return;
    authService.session().then(async (s) => {
      setMe(!!s); if (!s) return;
      const r = await d.db.from("entitlements").select("id", { count: "exact", head: true }).eq("owner_id", s.userId).eq("template_id", templateId).in("status", ["unused", "attached"]).is("gift_id", null);
      setCredits(r.error ? null : r.count ?? 0);
    });
  }, [templateId]);

  const publish = async () => {
    const d = cloudDeps(); if (!d || !localId) return;
    setBusy(true); setErr("");
    try {
      const r = await pushLocalDraft(d, localId);
      if (!r.ok && r.reason === "conflict") throw new Error("A newer version of this gift is in your account. Open the studio and choose which version to keep, then publish.");
      if (!r.ok) throw new Error(r.reason === "locked" ? "This gift is already published." : "We couldn't save this gift to your account first.");
      const link = getLink(localId); if (!link) throw new Error("We couldn't save this gift to your account first.");
      const res = await fetch(`/api/gifts/${link.giftId}/publish`, { method: "POST" });
      const j = (await res.json().catch(() => ({}))) as { ok?: boolean; url?: string; message?: string };
      if (!res.ok || !j.ok || !j.url) throw new Error(j.message ?? "We couldn't publish this gift.");
      setDone(`${window.location.origin}${j.url}`);
    } catch (e) { setErr(e instanceof CloudError ? e.message : e instanceof Error ? e.message : "We couldn't publish this gift."); }
    finally { setBusy(false); }
  };

  if (me === false) return <Notice title="Sign in to publish"><Link href={`/account/sign-in?next=${encodeURIComponent(`/create/${templateId}/publish`)}`} className="text-plum underline">Sign in</Link> so this gift can be saved to your account and given a private link.</Notice>;
  if (done) return (
    <div className="rounded-3xl border border-gold/50 bg-gold/10 p-5" role="status">
      <h2 className="text-xl font-medium text-midnight">Your gift is published</h2>
      <p className="mt-2 break-all text-sm">Private link: <a className="text-plum underline" href={done}>{done}</a></p>
      <div className="mt-3 flex flex-wrap gap-2"><button type="button" className="btn btn-primary !min-h-11 text-sm" onClick={async () => { try { await navigator.clipboard.writeText(done); setCopied(true); } catch { setCopied(false); } }}>{copied ? "Copied" : "Copy link"}</button><Link href="/gifts?tab=published" className="btn btn-ghost !min-h-11 text-sm">Manage in My gifts</Link></div>
      <p className="mt-2 text-xs text-charcoal/80">Anyone with this link can open the gift. It is not listed anywhere and is hidden from search engines. You can unpublish it from My gifts at any time.</p>
    </div>
  );
  return (
    <div className="rounded-3xl border border-gold/50 bg-gold/10 p-5">
      <h2 className="text-xl font-medium text-midnight">Publish from your account</h2>
      <p className="mt-1 text-sm text-charcoal/85">{credits === null ? "Checking your publish credits…" : credits > 0 ? `You have ${credits} publish credit${credits === 1 ? "" : "s"} for this experience.` : "You have no publish credit for this experience, so it can't be published yet. Online payment isn't switched on."}</p>
      <button type="button" onClick={publish} disabled={busy || !ready || !localId || credits === 0} className="btn btn-gold mt-3 w-full disabled:cursor-not-allowed disabled:opacity-50">{busy ? "Publishing…" : "Save to my account and publish"}</button>
      <p className="mt-2 text-xs text-charcoal/80">{!ready ? "Run “Check my gift” first." : "Your photographs and words are saved privately to your account first. The link is created by the server."}</p>
      {err && <p role="alert" className="mt-3 rounded-xl bg-white px-4 py-3 text-sm text-red-700">{err}</p>}
    </div>
  );
}
