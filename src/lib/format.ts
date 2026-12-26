export function parseDate(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const date = new Date(y, m - 1, d);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function combineDateTime(date: string, time: string): Date | null {
  const d = parseDate(date);
  if (!d) return null;
  const m = /^(\d{2}):(\d{2})$/.exec(time);
  if (m) d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  return d;
}

export function formatLongDate(iso: string): string {
  const d = parseDate(iso);
  if (!d) return "";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
}

export function formatWeekday(iso: string): string {
  const d = parseDate(iso);
  if (!d) return "";
  return d.toLocaleDateString("en-IN", { weekday: "long" });
}

export function formatTime(time: string): string {
  const m = /^(\d{2}):(\d{2})$/.exec(time);
  if (!m) return "";
  const h = Number(m[1]);
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m[2]} ${suffix}`;
}

export interface ScheduleItem {
  when: string;
  what: string;
}

/** Parses "time — event" lines. Accepts em dash, en dash or " - ". */
export function parseSchedule(text: string): ScheduleItem[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const m = /^(.*?)\s+[—–-]\s+(.*)$/.exec(line);
      return m ? { when: m[1]!.trim(), what: m[2]!.trim() } : { when: "", what: line };
    });
}

export interface Ceremony { when: string; what: string; detail: string }
/** Like parseSchedule but also accepts an optional third part: "when — ceremony — description". */
export function parseCeremonies(text: string): Ceremony[] {
  return text.split("\n").map((l) => l.trim()).filter(Boolean).map((line) => {
    const parts = line.split(/\s+[—–]\s+/);
    if (parts.length >= 3) return { when: parts[0]!.trim(), what: parts[1]!.trim(), detail: parts.slice(2).join(" — ").trim() };
    const m = /^(.*?)\s+[—–-]\s+(.*)$/.exec(line);
    return m ? { when: m[1]!.trim(), what: m[2]!.trim(), detail: "" } : { when: "", what: line, detail: "" };
  });
}

export type CeremonyKind = "haldi" | "mehendi" | "sangeet" | "muhurtham" | "feast";
/** Picks illustrative artwork for a ceremony from its name; undefined means use the neutral treatment. */
export function ceremonyKind(name: string): CeremonyKind | undefined {
  const n = name.toLowerCase();
  if (/haldi|pasupu|pithi/.test(n)) return "haldi";
  if (/mehend|mehnd|henna|gorintaku/.test(n)) return "mehendi";
  if (/sangeet|sangit|garba|dandiya|music|dance|cocktail/.test(n)) return "sangeet";
  if (/feast|lunch|dinner|bhojan|banquet|meal|reception/.test(n)) return "feast";
  if (/muhurt|wedding|vivah|pelli|phera|nikah|mangal|marriage|ceremony|engagement|betroth|nischit/.test(n)) return "muhurtham";
  return undefined;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

/* ---------- Timezone-aware event time ---------- */
export const TIMEZONES: { value: string; label: string }[] = [
  { value: "Asia/Kolkata", label: "India (IST)" },
  { value: "Asia/Dubai", label: "Dubai (GST)" },
  { value: "Asia/Singapore", label: "Singapore (SGT)" },
  { value: "Europe/London", label: "London (GMT/BST)" },
  { value: "Europe/Paris", label: "Central Europe (CET)" },
  { value: "America/New_York", label: "New York (ET)" },
  { value: "America/Chicago", label: "Chicago (CT)" },
  { value: "America/Los_Angeles", label: "Los Angeles (PT)" },
  { value: "Australia/Sydney", label: "Sydney (AEST)" },
];

function tzOffsetMs(at: Date, tz: string): number {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second));
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** The absolute instant for a wall-clock date/time in an IANA timezone (falls back to the viewer's zone). */
export function zonedDate(date: string, time: string, tz?: string): Date | null {
  if (!tz) return combineDateTime(date, time);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  try {
    const [y, mo, d] = date.split("-").map(Number) as [number, number, number];
    const m = /^(\d{2}):(\d{2})$/.exec(time);
    const wall = Date.UTC(y, mo - 1, d, m ? Number(m[1]) : 0, m ? Number(m[2]) : 0);
    let t = wall - tzOffsetMs(new Date(wall), tz);
    t = wall - tzOffsetMs(new Date(t), tz); // second pass handles DST edges
    return new Date(t);
  } catch {
    return combineDateTime(date, time);
  }
}

/** Builds an iCalendar (.ics) body for an "Add to Calendar" download. */
export function buildIcs(o: { title: string; start: Date; durationMinutes?: number; location?: string; description?: string; uid?: string }): string {
  const z = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
  const end = new Date(o.start.getTime() + (o.durationMinutes ?? 180) * 60000);
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Tap For Surprise//EN", "BEGIN:VEVENT",
    `UID:${o.uid ?? `${o.start.getTime()}@giftinatap`}`, `DTSTAMP:${z(new Date())}`,
    `DTSTART:${z(o.start)}`, `DTEND:${z(end)}`, `SUMMARY:${esc(o.title)}`,
    ...(o.location ? [`LOCATION:${esc(o.location)}`] : []),
    ...(o.description ? [`DESCRIPTION:${esc(o.description)}`] : []),
    "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");
}
