"use client";
import { ViewerReady } from "@/components/account/AccountProvider";

import Link from "next/link";
import { useEffect, useMemo, useReducer, useState } from "react";
import { CloudPublish } from "./CloudPublish";
import { CheckoutSummary, type CheckoutState } from "./Checkout";
import { Notice } from "@/components/shell/AppShell";
import { CAPABILITY_LABELS, paymentsTestMode, publicCapabilities } from "@/lib/config";
import { usePurchase } from "./usePurchase";
import { initialPublish, publishReducer } from "@/lib/gifts/publish-machine";
import { ownPhotos, validateContent } from "@/lib/gifts/validate";
import { quoteFor } from "@/lib/pricing";
import { EnquiryDialog } from "@/components/forms/EnquiryDialog";
import { getDraft, hydratePhotos, latestDraftFor } from "@/lib/storage/drafts";
import { cloneSample, restoreSamples } from "@/lib/templates/registry";
import type { GiftContent, TemplateMeta } from "@/lib/templates/types";

const STEPS = ["Personalise", "Preview", "Validate", "Review", "Options", "Payment", "Confirm"];

function PublishFlowInner({ meta, draftId }: { meta: TemplateMeta; draftId: string | null }) {
  const [st, dispatch] = useReducer(publishReducer, initialPublish);
  const [content, setContent] = useState<GiftContent | null>(null);
  const [id, setId] = useState<string | null>(null);
  const caps = publicCapabilities();
  const buy = usePurchase(meta.id, caps.payments);

  useEffect(() => {
    let live = true; let revoke = () => {};
    const rid = draftId ?? latestDraftFor(meta.id)?.id ?? null;
    const d = rid ? getDraft(rid) : null;
    if (!d || d.meta.templateId !== meta.id) { setContent(restoreSamples(meta, cloneSample(meta))); return; }
    setId(d.meta.id);
    hydratePhotos(d.meta.id, d.content).then((r) => { if (!live) return r.revoke(); revoke = r.revoke; setContent(r.content); });
    return () => { live = false; revoke(); };
  }, [meta, draftId]);

  const problems = useMemo(() => (content ? validateContent(meta, content) : {}), [meta, content]);
  const own = content ? ownPhotos(content).length : 0;
  const quote = useMemo(() => quoteFor(meta.id), [meta.id]);

  if (!content) return <div className="h-40 animate-pulse rounded-2xl bg-lavender/30" aria-busy />;
  const hasDraft = !!id;
  const idx = st.s === "editing" ? 2 : st.s === "validating" || st.s === "invalid" ? 2 : st.s === "review" ? 3 : st.s === "unavailable" || st.s === "awaiting_payment" || st.s === "paying" ? 5 : 6;
  const co: CheckoutState = caps.payments ? buy.state : st.s === "paying" || st.s === "verifying" ? "processing" : st.s === "failed" ? "failed" : st.s === "unavailable" ? "unavailable" : st.s === "published" ? "success" : "idle";

  const check = () => {
    dispatch({ t: "VALIDATE" });
    const list = Object.values(problems);
    if (!hasDraft) return dispatch({ t: "INVALID", problems: ["Save a draft first: open the studio and make your first change."] });
    if (list.length) dispatch({ t: "INVALID", problems: list }); else dispatch({ t: "VALID" });
  };
  const confirm = () => dispatch({ t: "CONFIRM", capsOk: caps.publishing, capability: "publishing", paymentRequired: true });

  return (
    <div>
      <Link href={`/create/${meta.id}${id ? `?d=${id}` : ""}`} className="text-sm text-plum underline-offset-4 hover:underline">← Back to editing</Link>
      <h1 className="mt-3 text-4xl font-medium text-midnight">Publish {meta.name}</h1>
      <ol className="mt-5 flex flex-wrap gap-2 text-xs" aria-label="Publishing steps">
        {STEPS.map((s, i) => <li key={s} aria-current={i === idx ? "step" : undefined} className={`rounded-full px-3 py-1.5 ${i < idx ? "bg-lavender/60 text-plum" : i === idx ? "bg-plum text-ivory" : "border border-plum/20 text-charcoal/75"}`}>{i + 1}. {s}</li>)}
      </ol>

      <div className="mt-6 space-y-5">
        {!caps.publishing && <Notice title="Publishing is not switched on yet">
          {(["auth", "database", "storage", "payments"] as const).map((k) => <span key={k} className="mr-3 inline-block">{caps[k] ? "✓" : "○"} {CAPABILITY_LABELS[k]}</span>)}
          <span className="mt-1 block">You can complete every review step. Nothing is uploaded, charged or published, and no share link is created until all of these are on.</span>
        </Notice>}

        <section aria-labelledby="rv-h" className="rounded-3xl border border-plum/15 bg-white p-5 sm:p-6">
          <h2 id="rv-h" className="text-2xl font-medium text-midnight">Review your gift</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li>Recipient: <strong>{content.recipientName || "not set"}</strong> · From: <strong>{content.senderName || "not set"}</strong></li>
            <li>Your own photographs: <strong>{own}</strong> of {meta.photoSlots}. Sample art is never published.</li>
            <li>Where it is stored: <strong>{caps.publishing ? "this device, and your account once you publish" : "this device only"}</strong>{caps.publishing ? "" : " (a local draft, not uploaded)"}.</li>
          </ul>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href={`/preview/${meta.slug}?draft=${id ?? "1"}`} className="btn btn-ghost !min-h-11 text-sm">Full-screen preview</Link>
            <button type="button" onClick={check} disabled={st.s === "published"} className="btn btn-primary !min-h-11 text-sm">Check my gift</button>
          </div>
          {st.s === "invalid" && <div className="mt-4"><Notice tone="warn" title="Please fix these first"><ul className="ml-4 list-disc">{st.problems.map((p) => <li key={p}>{p}</li>)}</ul></Notice></div>}
          {(st.s === "review" || st.s === "unavailable" || st.s === "awaiting_payment") && <div className="mt-4"><Notice title="Everything required is filled in">Ready for the final step.</Notice></div>}
        </section>

        <section aria-labelledby="op-h" className="rounded-3xl border border-plum/15 bg-white p-5 sm:p-6">
          <h2 id="op-h" className="text-2xl font-medium text-midnight">Publishing options</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-4"><dt>Visibility</dt><dd>Anyone who has the link (unlisted, hidden from search; not a password)</dd></div>
            <div className="flex justify-between gap-4"><dt>Link address</dt><dd className="text-charcoal/75">Created by the server when published</dd></div>
            <div className="flex justify-between gap-4"><dt>Expiry</dt><dd className="text-charcoal/75">Not configured</dd></div>
            <div className="flex justify-between gap-4" data-testid="opt-responses"><dt>Guest replies</dt><dd className="text-charcoal/75">{["royal-vows", "sacred-beginnings", "secret-celebration"].includes(meta.id) ? "RSVP form: guests give a name, yes/no/maybe and a head count. Only you can see the replies." : "None. This experience does not collect replies from the recipient."}</dd></div>
          </dl>
        </section>

        {caps.publishing && <CloudPublish templateId={meta.id} localId={id} ready={st.s === "review"} recipientName={content.recipientName} refreshKey={buy.state === "success" ? 1 : 0} />}
        {(!caps.publishing || caps.payments) && <CheckoutSummary template={meta} quote={quote} state={co} error={st.s === "failed" ? st.error : undefined} extras={caps.payments ? { message: buy.message, testMode: paymentsTestMode(), orderId: buy.orderId, onCheck: buy.check, next: caps.publishing ? undefined : { href: "/gifts", label: "Go to my gifts" }, signInHref: `/account/sign-in?next=/create/${meta.id}/publish` } : undefined} onPay={() => (caps.payments ? buy.pay() : dispatch({ t: "PAY" }))} onRetry={() => (caps.payments ? buy.pay() : dispatch({ t: "RETRY" }))} />}

        <section aria-labelledby="int-h" className="rounded-3xl border border-plum/15 bg-white p-5 sm:p-6">
          <h2 id="int-h" className="text-xl font-medium text-midnight">Want to hear when publishing opens?</h2>
          <p className="mt-1 text-sm text-charcoal/80">Entirely optional, and your draft is saved either way. Only your contact details and the name of this gift are sent. Your letter, photographs and personal content are never included.</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <EnquiryDialog label="Notify me when publishing is available" type="publish-interest" templateId={meta.id} title={`Publishing updates: ${meta.name}`} intro="Leave your name and email and we will let you know." messageOptional messageLabel="Anything we should know?" submitLabel="Notify me" className="btn btn-ghost !min-h-11 text-sm" />
            <EnquiryDialog label="Get assistance with this gift" type="support" templateId={meta.id} title={`Help with ${meta.name}`} intro="Describe what you need. Please don't paste private letters or photographs." className="btn btn-ghost !min-h-11 text-sm" />
          </div>
        </section>

        {!caps.publishing && <div className="rounded-3xl border border-gold/50 bg-gold/10 p-5">
          <button type="button" onClick={confirm} disabled={st.s !== "review"} className="btn btn-gold w-full disabled:cursor-not-allowed disabled:opacity-50">Confirm and publish</button>
          <p className="mt-2 text-xs text-charcoal/80">{st.s === "review" ? "Press to continue. Because online services are not switched on, this will explain what is missing instead of publishing." : "Run “Check my gift” first."}</p>
          {st.s === "unavailable" && <p role="alert" className="mt-3 rounded-xl bg-white px-4 py-3 text-sm">Not published. {CAPABILITY_LABELS.publishing} are not available yet, so no link was created and nothing was charged. Your draft is unchanged on this device.</p>}
        </div>}
      </div>
    </div>
  );
}

/** Waits until it is known whose browser drafts may be opened, so another account's drafts are never flashed or loaded. */
export function PublishFlow(props: Parameters<typeof PublishFlowInner>[0]) { return <ViewerReady><PublishFlowInner {...props} /></ViewerReady>; }
