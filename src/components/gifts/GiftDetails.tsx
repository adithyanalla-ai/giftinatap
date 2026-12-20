"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Notice } from "@/components/shell/AppShell";
import { EmptyState } from "./MyGifts";
import { ownPhotos } from "@/lib/gifts/validate";
import { getDraft, type StoredDraft } from "@/lib/storage/drafts";
import { getTemplate } from "@/lib/templates/registry";
import { unavailableCopy } from "@/lib/config";

export function GiftDetails({ id }: { id: string }) {
  const [d, setD] = useState<StoredDraft | null | undefined>(undefined);
  useEffect(() => { setD(getDraft(id)); }, [id]);
  if (d === undefined) return <div className="h-40 animate-pulse rounded-2xl bg-lavender/30" aria-busy />;
  if (!d) return <EmptyState title="Draft not found" body="This draft is not on this device. It may have been deleted, or it was saved in a different browser." action={{ href: "/gifts", label: "Back to My gifts" }} />;
  const t = getTemplate(d.meta.templateId);
  const rows: [string, string][] = [
    ["Experience", t?.name ?? d.meta.templateId],
    ["Status", d.meta.status === "archived" ? "Archived draft" : "Draft (not published)"],
    ["Recipient", d.content.recipientName || "Not set"],
    ["Created", new Date(d.meta.createdAt).toLocaleString()],
    ["Last edited", new Date(d.meta.updatedAt).toLocaleString()],
    ["Photographs", `${d.content.photos.filter((p) => !p.noSample).length} slots, saved on this device only`],
    ["Stored", "This browser only"],
  ];
  void ownPhotos;
  return (
    <div>
      <Link href="/gifts" className="text-sm text-plum underline-offset-4 hover:underline">← My gifts</Link>
      <h1 className="mt-3 text-4xl font-medium text-midnight">{d.meta.name}</h1>
      <dl className="mt-6 divide-y divide-plum/10 rounded-3xl border border-plum/15 bg-white">
        {rows.map(([k, v]) => <div key={k} className="grid gap-1 px-5 py-3 sm:grid-cols-[10rem_1fr]"><dt className="text-sm text-charcoal/60">{k}</dt><dd className="text-sm text-midnight">{v}</dd></div>)}
      </dl>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href={`/create/${d.meta.templateId}?d=${d.meta.id}`} className="btn btn-primary">Edit</Link>
        <Link href={`/preview/${t?.slug ?? d.meta.templateId}?draft=${d.meta.id}`} className="btn btn-ghost">Preview</Link>
        <Link href={`/create/${d.meta.templateId}/publish?d=${d.meta.id}`} className="btn btn-gold">Prepare to publish</Link>
      </div>
      <section aria-labelledby="share-h" className="mt-10">
        <h2 id="share-h" className="text-2xl font-medium text-midnight">Sharing</h2>
        <div className="mt-3"><Notice>No share link exists for this gift. {unavailableCopy("publishing")}</Notice></div>
        <div className="mt-4 flex flex-wrap gap-3">
          {["Copy link", "Share on WhatsApp", "Show QR code"].map((l) => <button key={l} type="button" disabled className="btn btn-ghost !min-h-11 !px-5 !py-2 text-sm opacity-50">{l}</button>)}
        </div>
      </section>
      <section aria-labelledby="resp-h" className="mt-10">
        <h2 id="resp-h" className="text-2xl font-medium text-midnight">Responses</h2>
        <p className="mt-2 text-sm text-charcoal/70">RSVPs and reactions from recipients will be listed here after the gift is published. None exist yet.</p>
      </section>
    </div>
  );
}
