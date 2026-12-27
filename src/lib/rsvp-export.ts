/** Owner-side helpers for RSVP responses: tallies, filtering and a spreadsheet-safe CSV. Pure, shared with tests. */
export interface RsvpRow { id: string; createdAt: string; name: string; attending: "yes" | "no" | "maybe"; guests: number }

export function parseRsvpRows(raw: { id: string; created_at: string; payload: unknown }[]): RsvpRow[] {
  const out: RsvpRow[] = [];
  for (const r of raw) {
    const p = (r.payload ?? {}) as Record<string, unknown>;
    const a = p.attending;
    if (typeof p.name !== "string" || (a !== "yes" && a !== "no" && a !== "maybe") || typeof p.guests !== "number") continue;
    out.push({ id: r.id, createdAt: r.created_at, name: p.name, attending: a, guests: p.guests });
  }
  return out;
}

export function tally(rows: RsvpRow[]) {
  const t = { replies: rows.length, yes: 0, maybe: 0, no: 0, guestsYes: 0, guestsMaybe: 0 };
  for (const r of rows) {
    t[r.attending] += 1;
    if (r.attending === "yes") t.guestsYes += r.guests;
    if (r.attending === "maybe") t.guestsMaybe += r.guests;
  }
  return t;
}

export function filterRows(rows: RsvpRow[], q: string, attending: "all" | "yes" | "no" | "maybe"): RsvpRow[] {
  const needle = q.trim().toLowerCase();
  return rows.filter((r) => (attending === "all" || r.attending === attending) && (!needle || r.name.toLowerCase().includes(needle)));
}

/** A cell that a spreadsheet could read as a formula (leading = + - @ tab CR) is prefixed with an apostrophe, and quotes are doubled. */
export function csvCell(v: string | number): string {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function toCsv(rows: RsvpRow[]): string {
  const head = ["Name", "Attending", "Guests", "Replied at (UTC)"].map(csvCell).join(",");
  const body = rows.map((r) => [r.name, r.attending, r.guests, r.createdAt].map(csvCell).join(","));
  return [head, ...body].join("\r\n") + "\r\n";
}
