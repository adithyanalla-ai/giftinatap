/** Sharing utilities. They only ever operate on a CONFIRMED public URL; anything else is refused. */
import QRCode from "qrcode";

export const isShareableUrl = (u: string): boolean => {
  try {
    const x = new URL(u);
    return (x.protocol === "https:" || (x.protocol === "http:" && x.hostname === "localhost")) && /^\/g\/[A-Za-z0-9_-]{8,64}$/.test(x.pathname);
  } catch { return false; }
};

export function whatsappUrl(url: string, message = "I made you a little gift:"): string | null {
  if (!isShareableUrl(url)) return null;
  return `https://wa.me/?text=${encodeURIComponent(`${message} ${url}`)}`;
}

export async function qrSvg(url: string): Promise<string | null> {
  if (!isShareableUrl(url)) return null;
  return QRCode.toString(url, { type: "svg", margin: 2, errorCorrectionLevel: "M", color: { dark: "#241d35", light: "#fff8f0" } });
}
export async function qrPngDataUrl(url: string): Promise<string | null> {
  if (!isShareableUrl(url)) return null;
  return QRCode.toDataURL(url, { margin: 2, width: 640, errorCorrectionLevel: "M", color: { dark: "#241d35", light: "#fff8f0" } });
}

export async function nativeShare(url: string, title: string): Promise<"shared" | "unsupported" | "cancelled" | "refused"> {
  if (!isShareableUrl(url)) return "refused";
  if (typeof navigator === "undefined" || !navigator.share) return "unsupported";
  try { await navigator.share({ title, url }); return "shared"; } catch { return "cancelled"; }
}
