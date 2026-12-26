import { readField } from "../templates/registry";
import type { GiftContent, TemplateMeta } from "../templates/types";

export type Problems = Record<string, string>;

/** Pure field validation shared by the studio, the publishing review and (later) the server. Unicode safe. */
export function validateContent(meta: TemplateMeta, c: GiftContent): Problems {
  const e: Problems = {};
  for (const f of meta.fields) {
    const v = readField(c, f.key).trim();
    const len = [...v].length; // count code points, so Telugu and Hindi are measured fairly
    if (f.required && !v) e[f.key] = `${f.label} is required.`;
    else if (f.max && len > f.max) e[f.key] = `Please keep this under ${f.max} characters.`;
    else if (f.kind === "date" && v && Number.isNaN(Date.parse(v))) e[f.key] = "Enter a valid date.";
    // control characters never belong in personal text
    else if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(v)) e[f.key] = "This text contains characters that cannot be used.";
  }
  if (c.musicUrl && !/^https:\/\/\S+\.(mp3|m4a|ogg|wav)(\?\S*)?$/i.test(c.musicUrl)) e.musicUrl = "Use a direct https link to an audio file you are licensed to use (mp3, m4a, ogg or wav).";
  return e;
}

/** Customer photos only: sample art must never count or be published. */
export const ownPhotos = (c: GiftContent) => c.photos.filter((p) => p.assetId || (p.src && p.src !== p.sampleSrc));
