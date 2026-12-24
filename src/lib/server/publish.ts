import { randomBytes } from "node:crypto";
import type { GiftContent } from "@/lib/templates/types";

/** Unguessable public slug: 18 random bytes, base64url (24 chars, 144 bits). Always matches ^[A-Za-z0-9_-]{8,64}$. */
export const newSlug = () => randomBytes(18).toString("base64url");

/**
 * Gift content is customer-controlled JSON, so a photo `path` inside it cannot be trusted. Every path must (1) sit under this gift's own
 * folder `<owner>/<gift>/` with no traversal, and (2) be backed by a gift_media row of this same gift. Returns the offending paths.
 */
export function badPhotoPaths(ownerId: string, giftId: string, content: GiftContent, mediaPaths: string[]): string[] {
  const prefix = `${ownerId}/${giftId}/`;
  const allowed = new Set(mediaPaths);
  return content.photos.flatMap((p) => (p.path === undefined || p.path === "" ? [] : [p.path])).filter((path) => !(typeof path === "string" && path.startsWith(prefix) && !path.includes("..") && !path.includes("//") && allowed.has(path)));
}

/** A gift needs the customer's own photographs only where the template has slots they filled; sample art is never published. */
export const photoPaths = (c: GiftContent) => c.photos.flatMap((p) => (p.path ? [p.path] : []));
