"use client";

import { useEffect, useState } from "react";
import { Notice } from "@/components/shell/AppShell";
import { isShareableUrl, nativeShare, qrPngDataUrl, qrSvg, whatsappUrl } from "@/lib/share";

/** Post-publish sharing. Refuses to render anything but a confirmed public gift URL. */
export function SharePanel({ url, title = "A gift for you" }: { url: string; title?: string }) {
  const ok = isShareableUrl(url);
  const [svg, setSvg] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [canNative, setCanNative] = useState(false);
  useEffect(() => { setCanNative(typeof navigator !== "undefined" && !!navigator.share); }, []);
  useEffect(() => { if (ok) void qrSvg(url).then(setSvg); }, [url, ok]);
  if (!ok) return <Notice tone="warn" title="No share link">Sharing is only available for a published gift with a confirmed link.</Notice>;
  const wa = whatsappUrl(url)!;
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setMsg("Link copied."); }
    catch { setMsg("Copy is blocked in this browser. Select the link above and copy it."); }
  };
  const download = async () => {
    const png = await qrPngDataUrl(url); if (!png) return;
    const a = document.createElement("a"); a.href = png; a.download = "tap-for-surprise-qr.png"; document.body.appendChild(a); a.click(); a.remove();
    setMsg("QR code downloaded.");
  };
  return (
    <section aria-labelledby="sh-h" className="rounded-3xl border border-plum/15 bg-white p-5 sm:p-6">
      <h2 id="sh-h" className="text-2xl font-medium text-midnight">Share your gift</h2>
      <label htmlFor="share-url" className="mt-4 block text-sm font-medium">Gift link</label>
      <input id="share-url" readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="mt-1 h-11 w-full rounded-xl border border-plum/20 bg-ivory px-3 text-sm" />
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" onClick={copy} className="btn btn-primary !min-h-11 text-sm">Copy link</button>
        <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-ghost !min-h-11 text-sm">Share on WhatsApp</a>
        {canNative && <button type="button" onClick={async () => { const r = await nativeShare(url, title); setMsg(r === "shared" ? "Shared." : r === "cancelled" ? "Sharing cancelled." : ""); }} className="btn btn-ghost !min-h-11 text-sm">Share…</button>}
        <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost !min-h-11 text-sm">Open gift</a>
      </div>
      {svg && (
        <div className="mt-6 flex flex-wrap items-center gap-5">
          <div className="h-40 w-40 overflow-hidden rounded-2xl border border-plum/15 [&_svg]:h-full [&_svg]:w-full" role="img" aria-label="QR code for the gift link" dangerouslySetInnerHTML={{ __html: svg }} />
          <button type="button" onClick={download} className="btn btn-ghost !min-h-11 text-sm">Download QR code</button>
        </div>
      )}
      <p role="status" className="mt-3 min-h-5 text-sm text-plum">{msg}</p>
    </section>
  );
}
