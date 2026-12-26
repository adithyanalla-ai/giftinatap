"use client";
import { useEffect, useRef, useState } from "react";
import { MAX_RECORDING_SECONDS, formatDuration } from "@/lib/media/limits";

const PREFERRED = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"];
type St = "idle" | "asking" | "recording" | "review" | "unsupported" | "denied" | "error";

/**
 * Records a voice message in the browser. Nothing is uploaded until the customer presses Save; Discard throws the recording away. The
 * microphone is released as soon as recording stops, and the recording is limited in length.
 */
export function VoiceRecorder({ onSave, busy }: { onSave: (blob: Blob, seconds: number) => void | Promise<void>; busy?: boolean }) {
  const [st, setSt] = useState<St>("idle");
  const [secs, setSecs] = useState(0);
  const [url, setUrl] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const blob = useRef<Blob | null>(null);
  const timer = useRef<number | null>(null);
  const t0 = useRef(0);

  const release = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; if (timer.current) window.clearInterval(timer.current); timer.current = null; };
  useEffect(() => () => { release(); if (url) URL.revokeObjectURL(url); }, [url]);

  const start = async () => {
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) return setSt("unsupported");
    setSt("asking");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = s;
      const type = PREFERRED.find((t) => MediaRecorder.isTypeSupported(t));
      const r = new MediaRecorder(s, type ? { mimeType: type } : undefined);
      chunks.current = [];
      r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      r.onstop = () => {
        release();
        const b = new Blob(chunks.current, { type: (r.mimeType || type || "audio/webm").split(";")[0] });
        blob.current = b; setSecs(Math.max(1, Math.round((Date.now() - t0.current) / 1000)));
        if (url) URL.revokeObjectURL(url);
        setUrl(URL.createObjectURL(b)); setSt("review");
      };
      rec.current = r; t0.current = Date.now(); setSecs(0); r.start(); setSt("recording");
      timer.current = window.setInterval(() => {
        const n = Math.round((Date.now() - t0.current) / 1000); setSecs(n);
        if (n >= MAX_RECORDING_SECONDS && r.state === "recording") r.stop();
      }, 500);
    } catch (e) { release(); setSt((e as DOMException)?.name === "NotAllowedError" || (e as DOMException)?.name === "SecurityError" ? "denied" : "error"); }
  };
  const stop = () => { if (rec.current?.state === "recording") rec.current.stop(); };
  const discard = () => { blob.current = null; if (url) URL.revokeObjectURL(url); setUrl(null); setSecs(0); setSt("idle"); };

  return (
    <div className="rounded-2xl border border-plum/15 bg-white p-4 text-sm" data-testid="voice-recorder">
      <h3 className="font-medium text-midnight">Record a voice message</h3>
      {st === "unsupported" && <p role="alert" className="mt-2 text-charcoal/80">This browser can&apos;t record audio. You can upload an MP3, M4A or WAV file instead.</p>}
      {st === "denied" && <p role="alert" className="mt-2 text-charcoal/80">Microphone access was blocked. Allow it in your browser&apos;s site settings and try again. Nothing was recorded.</p>}
      {st === "error" && <p role="alert" className="mt-2 text-charcoal/80">We couldn&apos;t start recording. Check that a microphone is connected and try again.</p>}
      {(st === "idle" || st === "denied" || st === "error" || st === "unsupported") && <button type="button" onClick={start} disabled={st === "unsupported"} className="btn btn-ghost mt-3 !min-h-11 !px-4 !py-1.5 text-sm">Start recording</button>}
      {st === "asking" && <p role="status" className="mt-2 text-charcoal/80">Waiting for microphone permission…</p>}
      {st === "recording" && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <span role="status" aria-live="polite" className="inline-flex items-center gap-2 text-[#9b2c3f]"><span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#9b2c3f]" aria-hidden /> Recording {formatDuration(secs)} / {formatDuration(MAX_RECORDING_SECONDS)}</span>
          <button type="button" onClick={stop} className="btn btn-primary !min-h-11 !px-4 !py-1.5 text-sm">Stop</button>
        </div>
      )}
      {st === "review" && url && (
        <div className="mt-3 space-y-3">
          { }
          <audio controls src={url} className="w-full" aria-label="Your recording" />
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => blob.current && void Promise.resolve(onSave(blob.current, secs)).then(discard)} className="btn btn-primary !min-h-11 !px-4 !py-1.5 text-sm">{busy ? "Saving…" : "Save to My Media"}</button>
            <button type="button" disabled={busy} onClick={discard} className="btn btn-ghost !min-h-11 !px-4 !py-1.5 text-sm">Discard and re-record</button>
          </div>
          <p className="text-xs text-charcoal/75">It is only saved when you press Save.</p>
        </div>
      )}
    </div>
  );
}
