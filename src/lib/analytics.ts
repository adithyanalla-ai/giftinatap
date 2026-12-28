/**
 * Privacy-conscious measurement for the non-payment customer journey. INERT BY DEFAULT.
 *
 * Nothing is sent unless ALL of these hold: NEXT_PUBLIC_ANALYTICS_ENABLED === "true", a provider endpoint is configured
 * (NEXT_PUBLIC_ANALYTICS_ENDPOINT, an https URL the owner controls), and the visitor has granted analytics consent
 * (localStorage "giat:consent-analytics" === "granted", to be set by a consent control the owner approves). No provider script is loaded here.
 *
 * Events are a closed list. Properties are a closed list of short, non-personal values. Free text, names, messages, photographs, audio,
 * video, e-mail addresses, phone numbers, gift tokens and gift links cannot be sent: they are not in the allowed property list, and any value
 * that looks like an address, a long token or a long string is dropped. The same event with the same key is recorded once per page load.
 */
export const EVENTS = ["home_view", "gift_discovery", "product_view", "gift_preview", "studio_enter", "draft_created", "studio_complete", "enquiry_submitted", "invitation_interaction"] as const;
export type AnalyticsEvent = (typeof EVENTS)[number];
const PROPS = ["template", "pack", "surface", "step", "interaction", "locale", "viewport"] as const;
export type AnalyticsProps = Partial<Record<(typeof PROPS)[number], string>>;

const sent = new Set<string>();
const SAFE = /^[a-z0-9][a-z0-9 _.\-/]{0,39}$/i;

/** Pure: builds the payload that WOULD be sent (or null). Exported for tests. */
export function buildPayload(event: string, props: Record<string, unknown> = {}): { event: AnalyticsEvent; props: AnalyticsProps } | null {
  if (!(EVENTS as readonly string[]).includes(event)) return null;
  const clean: AnalyticsProps = {};
  for (const k of PROPS) {
    const v = props[k];
    if (typeof v === "string" && SAFE.test(v) && !/@/.test(v) && !/^[a-z0-9_-]{24,}$/i.test(v)) clean[k] = v;
  }
  return { event: event as AnalyticsEvent, props: clean };
}

export function analyticsActive(env: { enabled?: string; endpoint?: string }, consent: string | null): boolean {
  return env.enabled === "true" && /^https:\/\//.test(env.endpoint ?? "") && consent === "granted";
}

export function track(event: AnalyticsEvent, props: AnalyticsProps = {}, key = ""): void {
  if (typeof window === "undefined") return;
  let consent: string | null = null; try { consent = window.localStorage.getItem("giat:consent-analytics"); } catch { /* storage blocked: treated as no consent */ }
  if (!analyticsActive({ enabled: process.env.NEXT_PUBLIC_ANALYTICS_ENABLED, endpoint: process.env.NEXT_PUBLIC_ANALYTICS_ENDPOINT }, consent)) return;
  const p = buildPayload(event, props); if (!p) return;
  const id = `${event}|${key}|${JSON.stringify(p.props)}`; if (sent.has(id)) return; sent.add(id);
  try { navigator.sendBeacon?.(process.env.NEXT_PUBLIC_ANALYTICS_ENDPOINT!, JSON.stringify({ ...p, path: window.location.pathname.replace(/\/g\/[^/]+/, "/g/:link"), t: Date.now() })); } catch { /* measurement must never break the page */ }
}
