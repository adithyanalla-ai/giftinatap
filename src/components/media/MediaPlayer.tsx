"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatDuration } from "@/lib/media/limits";

/**
 * V6.0.1: VIDEO ONLY, ALWAYS MUTED. A customer's clip may carry a soundtrack whose rights nobody can check, so it plays silently and
 * there is no mute, unmute or volume control. Audio attachments are not rendered at all. Only one item plays at a time and nothing
 * autoplays: playback always starts from the visitor's own press.
 */
let current: HTMLMediaElement | null = null;
const claim = (el: HTMLMediaElement) => { if (current && current !== el) current.pause(); current = el; };
const release = (el: HTMLMediaElement) => { if (current === el) current = null; };

export interface PlayerProps { kind: "video" | "audio"; src?: string; poster?: string; title: string; durationSeconds?: number }

export function MediaPlayer({ kind, src, poster, title, durationSeconds }: PlayerProps) {
  if (kind !== "video") return null; // legacy audio attachments never render
  return <SilentVideo src={src} poster={poster} title={title} durationSeconds={durationSeconds} />;
}

function SilentVideo({ src, poster, title, durationSeconds }: Omit<PlayerProps, "kind">) {
  const kind = "video" as const;
  const el = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  const box = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState(false);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(durationSeconds ?? 0);
  const [attempt, setAttempt] = useState(0);

  // Lazy loading: the file is not requested until the player scrolls near the viewport.
  useEffect(() => {
    const n = box.current; if (!n) return;
    if (typeof IntersectionObserver === "undefined") { setVisible(true); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setVisible(true); io.disconnect(); } }, { rootMargin: "200px" });
    io.observe(n); return () => io.disconnect();
  }, []);
  useEffect(() => () => { const m = el.current; if (m) { m.pause(); release(m); } }, []);

  const toggle = useCallback(() => {
    const m = el.current; if (!m) return;
    if (m.paused) { setErr(false); setLoading(true); void m.play().catch(() => { setLoading(false); setErr(true); }); } else m.pause();
  }, []);
  const seek = (v: number) => { const m = el.current; if (m && Number.isFinite(v)) { m.currentTime = v; setT(v); } };
  const handlers = {
    onPlay: () => { claim(el.current!); setPlaying(true); },
    onPause: () => { release(el.current!); setPlaying(false); },
    onEnded: () => { release(el.current!); setPlaying(false); },
    onWaiting: () => setLoading(true), onPlaying: () => setLoading(false), onCanPlay: () => setLoading(false),
    onError: () => { setErr(true); setLoading(false); },
    onLoadedMetadata: (e: React.SyntheticEvent<HTMLMediaElement>) => setDur(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : dur),
    onTimeUpdate: (e: React.SyntheticEvent<HTMLMediaElement>) => setT(e.currentTarget.currentTime),
    onVolumeChange: (e: React.SyntheticEvent<HTMLMediaElement>) => { e.currentTarget.muted = true; e.currentTarget.volume = 0; },
  };

  const showSrc = visible ? src : undefined;
  return (
    <figure ref={box} data-testid="personal-media" data-kind={kind} className="overflow-hidden rounded-3xl border border-plum/15 bg-white shadow-soft">
      {kind === "video" && (
        <div className="relative bg-midnight">
          { }
          <video key={attempt} ref={el} src={showSrc} muted poster={poster} preload="metadata" playsInline controlsList="nodownload noremoteplayback" disablePictureInPicture onClick={toggle} className="aspect-video w-full object-contain" {...handlers} />
          {loading && <span role="status" className="absolute inset-0 grid place-items-center"><span className="h-8 w-8 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-label="Loading" /></span>}
        </div>
      )}
      <figcaption className="p-3 sm:p-4">
        <p className="truncate text-sm font-medium text-midnight">{title}</p>
        {!src ? <p role="status" className="mt-2 text-sm text-charcoal/80">This item isn&apos;t available.</p>
        : err ? (
          <p role="alert" className="mt-2 text-sm text-charcoal/80">This couldn&apos;t be played. It may still be loading or your connection dropped. <button type="button" className="text-plum underline" onClick={() => { setErr(false); setAttempt((a) => a + 1); }}>Try again</button></p>
        ) : (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
            <button type="button" onClick={toggle} aria-label={playing ? `Pause ${title}` : `Play ${title}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-plum text-white">
              {loading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden /> : playing ? <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden><rect x="2" y="1" width="3.5" height="12" rx="1" fill="currentColor" /><rect x="8.5" y="1" width="3.5" height="12" rx="1" fill="currentColor" /></svg> : <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden><path d="M3 1.5v11l9-5.5z" fill="currentColor" /></svg>}
            </button>
            <div className="min-w-[8rem] flex-1">
              <input type="range" min={0} max={dur || 0} step={0.1} value={Math.min(t, dur || 0)} onChange={(e) => seek(Number(e.target.value))} aria-label={`Playback position for ${title}`} className="w-full accent-[var(--color-plum)]" disabled={!dur} />
            </div>
            <span className="shrink-0 text-xs tabular-nums text-charcoal/75">{formatDuration(t)} / {formatDuration(dur) || "--:--"}</span>
            <span className="shrink-0 text-xs text-charcoal/75" data-testid="silent-note">Plays without sound</span>
          </div>
        )}
      </figcaption>
    </figure>
  );
}
