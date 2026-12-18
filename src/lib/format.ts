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

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}
