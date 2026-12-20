/** Image helpers for the photobooth. Everything stays in the browser. */
export const MAX_EDGE = 1600;

/** Draws a frame or bitmap to a JPEG blob, downscaled to MAX_EDGE. `mirror` flips horizontally (front camera). */
export function toJpeg(src: CanvasImageSource, w: number, h: number, mirror = false): Promise<Blob> {
  const k = Math.min(1, MAX_EDGE / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
  const c = document.createElement("canvas"); c.width = cw; c.height = ch;
  const g = c.getContext("2d");
  if (!g) return Promise.reject(new Error("canvas unavailable"));
  if (mirror) { g.translate(cw, 0); g.scale(-1, 1); }
  g.drawImage(src, 0, 0, cw, ch);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("capture failed"))), "image/jpeg", 0.88));
}

/** Reads a chosen image file (respecting EXIF rotation) into a downscaled JPEG. */
export async function fileToJpeg(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  try { return await toJpeg(bmp, bmp.width, bmp.height); } finally { bmp.close(); }
}

/** A downloadable Polaroid: white card, the photo, a handwritten caption and a small GiftInATap mark. */
export async function polaroidBlob(photo: Blob, caption: string): Promise<Blob> {
  const bmp = await createImageBitmap(photo);
  const W = 1000, pad = 56, pw = W - pad * 2, ph = Math.round(pw * 1.1), H = pad + ph + 190;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fffdf9"; g.fillRect(0, 0, W, H);
  const s = Math.max(pw / bmp.width, ph / bmp.height), dw = bmp.width * s, dh = bmp.height * s;
  g.save(); g.beginPath(); g.rect(pad, pad, pw, ph); g.clip(); g.drawImage(bmp, pad + (pw - dw) / 2, pad + (ph - dh) / 2, dw, dh); g.restore();
  bmp.close();
  g.fillStyle = "#6b3657"; g.textAlign = "center";
  g.font = "64px Caveat, 'Segoe Script', cursive"; g.fillText((caption || "Partners in crime").slice(0, 40), W / 2, pad + ph + 92);
  g.fillStyle = "rgba(107,54,87,0.6)"; g.font = "500 24px Poppins, sans-serif"; g.fillText("GiftInATap", W / 2, H - 44);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("export failed"))), "image/jpeg", 0.9));
}
