"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Tiny typed scene state machine for cinematic openings.
 * closed → anticipating → opening → revealed (content visible, scroll free).
 * Rapid taps are ignored while a transition runs, every timer is cleared on unmount,
 * skip() jumps straight to "revealed", and replay() returns to "closed".
 * `durations` are the time spent in anticipating and opening.
 */
export type ScenePhase = "closed" | "anticipating" | "opening" | "revealed";

export function useScene({ anticipate = 220, opening = 2300, reduced = false, onPhase }: { anticipate?: number; opening?: number; reduced?: boolean; onPhase?: (p: ScenePhase) => void }) {
  const [phase, setPhaseState] = useState<ScenePhase>("closed");
  const phaseRef = useRef<ScenePhase>("closed");
  const timers = useRef<number[]>([]);
  const cb = useRef(onPhase);
  useEffect(() => { cb.current = onPhase; });

  const clear = () => { timers.current.forEach((t) => window.clearTimeout(t)); timers.current = []; };
  const set = useCallback((p: ScenePhase) => { phaseRef.current = p; setPhaseState(p); cb.current?.(p); }, []);
  useEffect(() => clear, []);

  const start = useCallback(() => {
    if (phaseRef.current !== "closed") return;
    if (reduced) { set("revealed"); return; }
    set("anticipating");
    timers.current.push(window.setTimeout(() => {
      set("opening");
      timers.current.push(window.setTimeout(() => set("revealed"), opening));
    }, anticipate));
  }, [anticipate, opening, reduced, set]);
  const skip = useCallback(() => { clear(); set("revealed"); }, [set]);
  const replay = useCallback(() => { clear(); set("closed"); }, [set]);
  return { phase, start, skip, replay };
}
