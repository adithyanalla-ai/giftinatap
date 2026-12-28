"use client";
import { useEffect } from "react";
import { track, type AnalyticsEvent, type AnalyticsProps } from "@/lib/analytics";

/** Records one analytics event when mounted (a no-op unless measurement is enabled and consented; see src/lib/analytics.ts). */
export function TrackOnce({ event, props, id = "" }: { event: AnalyticsEvent; props?: AnalyticsProps; id?: string }) {
  useEffect(() => { track(event, props, id); }, [event, props, id]);
  return null;
}
