# GiftInATap publish & share — backend contract

The frontend ships with publishing **disabled** (`NEXT_PUBLIC_PUBLISHING_ENABLED` unset). The UI never shows a
success state, share link, QR code or "published" badge unless a real backend call has succeeded.
All calls go through `src/lib/publishing.ts` (`PublishingService`). Implement that interface against any backend.

## Data model

```
Gift {
  id            string   // opaque, unguessable (>=128 bits), used as shareId
  templateId    TemplateId
  content       GiftContent   // text, accent, extras (JSON)
  photos        { slotId, objectKey, width, height, caption }[]
  status        "draft" | "published" | "unpublished"
  ownerId       string
  createdAt, publishedAt, updatedAt
}
```

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/gifts` | Create a draft. Body: `{ templateId, content }`. Returns `{ id }`. |
| PUT | `/api/gifts/:id/photos/:slotId` | Upload one photo (multipart). Server re-validates type and size, strips EXIF, resizes. |
| POST | `/api/gifts/:id/publish` | Validate required fields server-side, mark published. Returns `{ id, url }` where `url = <site>/g/<id>`. |
| POST | `/api/gifts/:id/unpublish` | Make the link return 410/not-available. |
| DELETE | `/api/gifts/:id` | Delete gift and photos. |
| GET | `/api/gifts/:id` | Public read of a *published* gift for `/g/[shareId]` (no owner data). |
| POST | `/api/gifts/:id/rsvp` | Store guest response. Rate-limited, validated, no PII beyond what the guest enters. |

## Rules

- Server-side validation mirrors the client (`validate()` in the editor) and is authoritative.
- Photos are never publicly listable; serve via signed or unguessable URLs.
- `/g/[shareId]` pages are `noindex, nofollow` and excluded from the sitemap; the route currently renders a
  not-available state because no backend exists.
- Payments (if ever added) are out of scope here; `publish` may be gated by the business later.
- No microphone access; no analytics on recipient pages without consent.

## Frontend states to drive

`idle → validating → uploading(progress) → publishing → success{url} | failure{message, retry}`.
Share actions (copy, WhatsApp, native share, QR, unpublish) appear only after `success` from a real call.

## Character-world templates (v3): what the backend must know

The six character templates add **no new endpoints and no new storage shape**. They use the same `GiftContent` document
(`recipientName`, `senderName`, `message`, `accent`, `musicUrl`, `extras`, `photos`), so the existing `gifts` table and
`photos` bucket described above are enough. Template ids to whitelist: `will-you-be-mine`, `my-favourite-human`,
`partners-in-crime`, `sorry-my-favourite-person`, `reasons-youre-special`, `little-birthday-surprise`.

Things the server must handle that are new in practice:

- **Longer `extras` values.** Reasons, wishes, inside jokes and photo dates are newline separated lists stored in single
  `extras` strings (up to about 1.6 KB each). Validate by length and strip control characters; render as text only.
- **The proposal answer is NOT collected.** "Yes" and "Not yet" in *Will You Be Mine?* only change what the recipient sees
  on their own screen. Nothing is sent. If you ever want to notify the sender, that needs a new, explicit, opt-in endpoint
  (for example `POST /api/gifts/:id/response`), a privacy notice and consent wording. It is deliberately not built.
- **Sample art must never be published.** `sampleSrc` is stripped before save, as it already is for drafts.
- **Character artwork is static, bundled and public** under `/assets/v3`. It needs no storage, signing or per-gift copy.
- **Music** stays optional and licensed by the customer. Nothing plays until the recipient taps.

Until Supabase and Razorpay are connected, `publishing.ts` still reports "not enabled" and the studio shows that honestly.
Previews, Quick Preview and drafts work without any backend.
