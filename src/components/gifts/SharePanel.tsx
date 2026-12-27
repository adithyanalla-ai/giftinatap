"use client";
import { useEffect, useState } from "react";
import { isShareableUrl, nativeShare, qrPngDataUrl, qrSvg, whatsappUrl } from "@/lib/share";

/**
 * Sharing options for ONE confirmed gift link. Nothing is sent automatically: every option opens the person's own app (or copies the
 * link) and they choose whom to send it to. The wording is honest: anyone who has the link can open the gift.
 */
export function SharePanel({ url, title, recipient }: { url: string; title: string; recipient?: string }) {
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [note, setNote] = useState("");
  const [canNative, setCanNative] = useState(false);
  useEffect(() => { setCanNative(typeof navigator !== "undefined" && typeof navigator.share === "function"); }, []);
  useEffect(() => { if (showQr && !qr) void qrSvg(url).then(setQr); }, [showQr, qr, url]);
  if (!isShareableUrl(url)) return <p role="alert" className="text-sm text-red-700">This link can&apos;t be shared because it isn&apos;t a valid gift link.</p>;

  const msg = recipient ? `I made something for ${recipient}:` : "I made you a little gift:";
  const wa = whatsappUrl(url, msg);
  const mail = `mailto:?subject=${encodeURIComponent("A little surprise for you")}&body=${encodeURIComponent(`${msg}\n\n${url}`)}`;
  const copy = async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setNote("Link copied."); window.setTimeout(() => setCopied(false), 2500); } catch { setNote("Copy didn't work here. Select the link and copy it by hand."); } };
  const download = async () => { const png = await qrPngDataUrl(url); if (!png) return; const a = document.createElement("a"); a.href = png; a.download = "tap-for-surprise-qr.png"; a.click(); };

  return (
    <div data-testid="share-panel" className="space-y-3">
      <p className="break-all rounded-xl bg-white px-3 py-2 text-sm text-midnight" data-testid="share-url">{url}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={copy} className="btn btn-primary !min-h-11 text-sm">{copied ? "Copied" : "Copy link"}</button>
        {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-ghost !min-h-11 text-sm">WhatsApp</a>}
        {canNative && <button type="button" className="btn btn-ghost !min-h-11 text-sm" onClick={async () => { const r = await nativeShare(url, title); if (r === "unsupported") setNote("Your browser can't open the share sheet. Use Copy link."); }}>Share…</button>}
        <a href={mail} className="btn btn-ghost !min-h-11 text-sm">Email</a>
        <button type="button" aria-expanded={showQr} className="btn btn-ghost !min-h-11 text-sm" onClick={() => setShowQr((v) => !v)}>{showQr ? "Hide QR code" : "QR code"}</button>
      </div>
      {showQr && (
        <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-white p-3">
          {qr ? <div role="img" aria-label="QR code for the gift link" className="h-36 w-36" dangerouslySetInnerHTML={{ __html: qr }} /> : <div className="h-36 w-36 animate-pulse rounded-xl bg-lavender/40" aria-busy />}
          <button type="button" className="btn btn-ghost !min-h-11 text-sm" onClick={download}>Download QR (PNG)</button>
        </div>
      )}
      <p role="status" className="min-h-5 text-xs text-plum">{note}</p>
      <p className="text-xs text-charcoal/80">Anyone who has this link can open the gift, so share it only with the people you mean to. It isn&apos;t listed anywhere and search engines are asked to skip it, but a link is not a password. Sharing opens your own app; nothing is sent for you.</p>
    </div>
  );
}
