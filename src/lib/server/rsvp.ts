import { createHash } from "node:crypto";

export interface RsvpInput { name: string; attending: "yes" | "no" | "maybe"; guests: number }
/** Pure validation, shared with tests. Names are trimmed and collapsed; guest count is a whole number 1-10. */
export function validateRsvp(b: Record<string, unknown>): { ok: true; value: RsvpInput } | { ok: false; message: string } {
  const name = typeof b.name === "string" ? b.name.replace(/\s+/g, " ").trim() : "";
  if ([...name].length < 2 || [...name].length > 60) return { ok: false, message: "Please enter your name (2 to 60 characters)." };
  if (/[\u0000-\u001f\u007f<>]/.test(name)) return { ok: false, message: "Your name contains characters we can't accept." };
  if (b.attending !== "yes" && b.attending !== "no" && b.attending !== "maybe") return { ok: false, message: "Please choose whether you will attend." };
  const guests = b.guests;
  if (typeof guests !== "number" || !Number.isInteger(guests) || guests < 1 || guests > 10) return { ok: false, message: "Number of guests must be between 1 and 10." };
  return { ok: true, value: { name, attending: b.attending, guests } };
}
/** One reply per guest name per invitation (case and spacing ignored). The database also enforces this with a unique index. */
export const rsvpDedupeKey = (name: string) => createHash("sha256").update(name.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim()).digest("hex").slice(0, 32);

