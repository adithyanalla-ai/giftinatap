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
/** Frames the photo in the Asset 95 Polaroid (transparent overlay; photo drawn behind its measured aperture). */
export async function polaroidBlob(photo: Blob, caption: string): Promise<Blob> {
  const bmp = await createImageBitmap(photo);
  const frame = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("frame failed")); i.src = "/assets/v5/polaroid.webp"; });
  const W = 1000, H = Math.round((W * 856) / 900);
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fffdf9"; g.fillRect(0, 0, W, H);
  const x = W * 0.1324, y = H * 0.1106, pw = W * 0.7344, ph = H * 0.7117;
  const s = Math.max(pw / bmp.width, ph / bmp.height), dw = bmp.width * s, dh = bmp.height * s;
  g.save(); g.beginPath(); g.rect(x, y, pw, ph); g.clip(); g.drawImage(bmp, x + (pw - dw) / 2, y + (ph - dh) / 2, dw, dh); g.restore();
  bmp.close();
  g.drawImage(frame, 0, 0, W, H);
  g.fillStyle = "#6b3657"; g.textAlign = "center"; g.textBaseline = "middle";
  g.font = "56px Caveat, 'Segoe Script', cursive"; g.fillText((caption || "Partners in crime").slice(0, 40), W / 2, H * 0.915, W * 0.8);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("export failed"))), "image/jpeg", 0.9));
}
