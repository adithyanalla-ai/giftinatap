"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Notice } from "@/components/shell/AppShell";
import { authService } from "@/lib/auth";
import { cloudDeps } from "@/lib/cloud/client";
import { CloudError } from "@/lib/cloud/errors";
import { getLink, pushLocalDraft } from "@/lib/cloud/sync";
import { giftUrl } from "@/lib/publish-link";
import { SharePanel } from "@/components/gifts/SharePanel";
import type { TemplateId } from "@/lib/templates/types";

/**
 * Publishing from the customer's account. No payment happens here: the server publishes only when the account holds an available
 * publish credit (entitlement) for this experience, and says so plainly when it does not.
 */
export function CloudPublish({ templateId, localId, ready, recipientName = "", refreshKey = 0 }: { templateId: TemplateId; localId: string | null; ready: boolean; recipientName?: string; refreshKey?: number }) {
  const [me, setMe] = useState<boolean | null>(null);
  const [credits, setCredits] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [recipient, setRecipient] = useState("");

  useEffect(() => {
    const d = cloudDeps(); if (!d) return;
    authService.session().then(async (s) => {
      setMe(!!s); if (!s) return;
      const r = await d.db.from("entitlements").select("id", { count: "exact", head: true }).eq("owner_id", s.userId).eq("template_id", templateId).in("status", ["unused", "attached"]).is("gift_id", null);
      setCredits(r.error ? null : r.count ?? 0);
    });
  }, [templateId, refreshKey]);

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
      const slug = j.url.replace(/^\/g\//, ""); const shareLink = giftUrl(slug); if (!shareLink) throw new Error("The gift was published but its link could not be built. Open My gifts to find it.");
      setRecipient(recipientName); setDone(shareLink);
    } catch (e) { setErr(e instanceof CloudError ? e.message : e instanceof Error ? e.message : "We couldn't publish this gift."); }
    finally { setBusy(false); }
  };

  if (me === false) return <Notice title="Sign in to publish"><Link href={`/account/sign-in?next=${encodeURIComponent(`/create/${templateId}/publish`)}`} className="text-plum underline">Sign in</Link> so this gift can be saved to your account and given a private link.</Notice>;
  if (done) return (
    <div className="rounded-3xl border border-gold/50 bg-gold/10 p-5" role="status" data-testid="publish-success">
      <h2 className="text-xl font-medium text-midnight">Your gift is published</h2>
      <p className="mt-1 text-sm text-charcoal/85">Here is its link. Send it when you are ready; nothing has been sent for you.</p>
      <div className="mt-3"><SharePanel url={done} title="A little surprise" recipient={recipient || undefined} /></div>
      <div className="mt-3 flex flex-wrap gap-2"><Link href="/gifts?tab=published" className="btn btn-ghost !min-h-11 text-sm">Manage in My gifts</Link></div>
      <p className="mt-2 text-xs text-charcoal/80">You can unpublish it from My gifts at any time. Unpublishing switches the link off; republishing brings it back on the same link.</p>
    </div>
  );
  return (
    <div className="rounded-3xl border border-gold/50 bg-gold/10 p-5">
      <h2 className="text-xl font-medium text-midnight">Publish from your account</h2>
      <ul data-testid="readiness" aria-label="Publishing readiness" className="mt-2 space-y-1 text-sm">
        {([
          ["Signed in to your account", me === true],
          ["Gift checked (“Check my gift”)", ready],
          ["Publish credit for this experience", credits === null ? null : credits > 0],
        ] as [string, boolean | null][]).map(([label, v]) => <li key={label} className="flex gap-2"><span aria-hidden className={v ? "text-green-700" : v === false ? "text-red-700" : "text-charcoal/50"}>{v ? "✓" : v === false ? "✗" : "…"}</span><span>{label}<span className="sr-only">{v ? ": done" : v === false ? ": not yet" : ": checking"}</span></span></li>)}
        <li className="flex gap-2 text-charcoal/75"><span aria-hidden>•</span><span>Photographs and recordings are verified by the server when you publish. If any is missing, nothing is published and you are told which kind.</span></li>
      </ul>
      <p className="mt-2 text-sm text-charcoal/85">{credits === null ? "Checking your publish credits…" : credits > 0 ? `You have ${credits} publish credit${credits === 1 ? "" : "s"} for this experience.` : "You have no publish credit for this experience, so it can't be published yet. Online payment isn't switched on."}</p>
      <button type="button" onClick={publish} disabled={busy || !ready || !localId || credits === 0} className="btn btn-gold mt-3 w-full disabled:cursor-not-allowed disabled:opacity-50">{busy ? "Publishing…" : "Save to my account and publish"}</button>
      <p className="mt-2 text-xs text-charcoal/80">{!ready ? "Run “Check my gift” first." : "Your photographs and words are saved privately to your account first. The link is created by the server."}</p>
      {err && <p role="alert" className="mt-3 rounded-xl bg-white px-4 py-3 text-sm text-red-700">{err}</p>}
    </div>
  );
}
