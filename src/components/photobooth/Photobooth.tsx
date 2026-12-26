"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sfx } from "@/lib/sound";
import { usePrefersReducedMotion } from "@/components/ui/hooks";
import { fileToJpeg, polaroidBlob, toJpeg } from "./image";
import { usePhotobooth } from "./context";

type Phase = "intro" | "requesting" | "live" | "countdown" | "review" | "error";
type Problem = "denied" | "nocamera" | "busy" | "unsupported" | "failed" | "badfile";

const PROBLEM: Record<Problem, { title: string; body: string }> = {
  denied: { title: "Camera permission was not given", body: "That is completely fine. You can allow the camera in your browser's site settings and try again, or upload a photo you already have." },
  nocamera: { title: "No camera was found", body: "This device does not seem to have a camera available. You can upload a photo instead." },
  busy: { title: "The camera is busy", body: "Another app may be using it. Close that app and try again, or upload a photo instead." },
  unsupported: { title: "This browser cannot open the camera here", body: "Camera access needs a modern browser on a secure page. You can upload a photo instead." },
  failed: { title: "The camera did not start", body: "Something went wrong while starting it. Try again, or upload a photo instead." },
  badfile: { title: "That file could not be used", body: "Choose a JPEG, PNG or WebP image and try again." },
};

/** Diagnostics for tests: how many camera streams are live right now. No image data is exposed. */
const cam = typeof window !== "undefined" ? ((window as unknown as { __giatCamera?: { live: number; started: number; stopped: number } }).__giatCamera ??= { live: 0, started: 0, stopped: 0 }) : { live: 0, started: 0, stopped: 0 };

/**
 * A real photobooth. The camera is optional and starts only after the visitor presses "Turn on camera".
 * Never asks for the microphone. Takes one still only after an explicit Capture press. Never uploads anything.
 * Every exit path (close, cancel, Escape, navigation, tab hidden, unmount) stops the camera tracks.
 */
export function Photobooth({ open, onClose, onUse, title = "Photobooth", frameCaption = "Partners in crime", useLabel }: {
  open: boolean;
  onClose: () => void;
  /** Called with the captured/uploaded still and its optional caption. */
  onUse: (photo: Blob, caption: string) => void;
  title?: string;
  frameCaption?: string;
  useLabel?: string;
}) {
  const { mode, saveToGift } = usePhotobooth();
  const reduced = usePrefersReducedMotion();
  const dlg = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const timers = useRef<number[]>([]);
  const isOpen = useRef(false);
  const [phase, setPhase] = useState<Phase>("intro");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [mirror, setMirror] = useState(true);
  const [multi, setMulti] = useState(false);
  const [count, setCount] = useState(3);
  const [flash, setFlash] = useState(false);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [hasCamApi, setHasCamApi] = useState(false); // read after mount so server and client markup match
  useEffect(() => { setHasCamApi(!!navigator.mediaDevices?.getUserMedia); }, []);

  const stopCamera = useCallback(() => {
    const s = stream.current;
    if (s) { s.getTracks().forEach((t) => t.stop()); stream.current = null; cam.live = Math.max(0, cam.live - 1); cam.stopped++; }
    if (video.current) video.current.srcObject = null;
  }, []);
  const clearTimers = useCallback(() => { timers.current.forEach((t) => window.clearTimeout(t)); timers.current = []; }, []);
  const dropPhoto = useCallback(() => { setUrl((u) => { if (u) URL.revokeObjectURL(u); return null; }); setPhoto(null); }, []);
  const reset = useCallback(() => { clearTimers(); stopCamera(); dropPhoto(); setPhase("intro"); setProblem(null); setCaption(""); setNote(""); setSaving(false); }, [clearTimers, stopCamera, dropPhoto]);

  // open/close the native dialog; always release the camera and the photo when it closes
  useEffect(() => {
    const d = dlg.current; if (!d) return;
    if (open && !d.open) { isOpen.current = true; d.showModal(); }
    if (!open && d.open) d.close();
    if (!open) { isOpen.current = false; reset(); }
  }, [open, reset]);
  useEffect(() => {
    const stopAll = () => { stopCamera(); };
    const hidden = () => { if (document.hidden && stream.current) { stopCamera(); clearTimers(); setPhase("intro"); setNote("The camera was turned off because you left this tab."); } };
    window.addEventListener("pagehide", stopAll);
    document.addEventListener("visibilitychange", hidden);
    return () => { window.removeEventListener("pagehide", stopAll); document.removeEventListener("visibilitychange", hidden); isOpen.current = false; clearTimers(); stopCamera(); };
  }, [stopCamera, clearTimers]);
  useEffect(() => () => { setUrl((u) => { if (u) URL.revokeObjectURL(u); return null; }); }, []);

  const fail = (p: Problem) => { stopCamera(); setProblem(p); setPhase("error"); };

  const start = useCallback(async (want: "user" | "environment" = facing) => {
    setNote(""); setProblem(null);
    if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) return fail("unsupported");
    stopCamera(); setPhase("requesting"); setFacing(want);
    try {
      // video only: the microphone is never requested
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: want }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
      if (!isOpen.current) { s.getTracks().forEach((t) => t.stop()); return; } // closed while the browser prompt was up
      stream.current = s; cam.live++; cam.started++;
      const front = (s.getVideoTracks()[0]?.getSettings().facingMode ?? want) !== "environment";
      setMirror(front);
      const v = video.current;
      if (v) { v.srcObject = s; await v.play().catch(() => {}); }
      try { setMulti((await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput").length > 1); } catch { setMulti(false); }
      setPhase("live");
    } catch (e) {
      const n = e instanceof DOMException ? e.name : "";
      fail(n === "NotAllowedError" || n === "SecurityError" ? "denied" : n === "NotFoundError" || n === "OverconstrainedError" || n === "DevicesNotFoundError" ? "nocamera" : n === "NotReadableError" || n === "AbortError" ? "busy" : "failed");
    }
  }, [facing, stopCamera]); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = useCallback(async () => {
    const v = video.current; if (!v || !v.videoWidth) return fail("failed");
    try {
      const blob = await toJpeg(v, v.videoWidth, v.videoHeight, mirror);
      sfx("shutter");
      if (!reduced) { setFlash(true); timers.current.push(window.setTimeout(() => setFlash(false), 520)); }
      stopCamera(); // the stream is released the moment the still is taken
      setPhoto(blob); setUrl(URL.createObjectURL(blob)); setPhase("review");
    } catch { fail("failed"); }
  }, [mirror, reduced, stopCamera]); // eslint-disable-line react-hooks/exhaustive-deps

  const capture = () => {
    if (phase !== "live") return;
    setPhase("countdown"); setCount(3); sfx("countdown");
    [1, 2].forEach((i) => timers.current.push(window.setTimeout(() => { setCount(3 - i); sfx("countdown"); }, i * 900)));
    timers.current.push(window.setTimeout(() => void finish(), 2700));
  };
  const cancelCountdown = () => { clearTimers(); setPhase("live"); };

  const onFile = async (f?: File | null) => {
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return fail("badfile");
    try { const b = await fileToJpeg(f); stopCamera(); dropPhoto(); setPhoto(b); setUrl(URL.createObjectURL(b)); setPhase("review"); setNote(""); } catch { fail("badfile"); }
  };

  const download = async () => {
    if (!photo) return;
    const framed = await polaroidBlob(photo, caption.trim() || frameCaption);
    const u = URL.createObjectURL(framed);
    const a = document.createElement("a"); a.href = u; a.download = "tap-for-surprise-polaroid.jpg"; document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(() => URL.revokeObjectURL(u), 1500);
    setNote("Saved to your downloads. It stays on this device.");
  };
  const use = () => { if (!photo) return; onUse(photo, caption.trim()); onClose(); };
  const saveGift = async () => {
    if (!photo || !saveToGift) return;
    setSaving(true);
    try { const r = await saveToGift(photo, caption.trim()); setNote(r.replaced ? `Saved to your gift, replacing photo ${r.slot + 1}. You can change or remove it in the Photos step.` : `Saved to your gift as photo ${r.slot + 1}. You can caption, replace or remove it in the Photos step.`); onUse(photo, caption.trim()); }
    catch (e) { setNote(e instanceof Error ? e.message : "It could not be saved. Try again."); }
    setSaving(false);
  };
  const retake = () => { dropPhoto(); setCaption(""); setNote(""); setPhase("intro"); void start(facing); };

  const btn = "btn !min-h-11 !px-5 !py-2 text-sm";
  const upload = (
    <label className={`${btn} btn-ghost cursor-pointer`}>
      Upload a photo
      <input data-testid="booth-upload" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Upload a photo instead" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
    </label>
  );

  return (
    <dialog ref={dlg} data-testid="photobooth" aria-labelledby="booth-title" onClose={onClose} onCancel={(e) => { e.preventDefault(); onClose(); }}
      className="m-auto w-[min(94vw,34rem)] max-h-[94dvh] overflow-y-auto rounded-[1.6rem] border-0 bg-[#fff8f0] p-0 text-midnight shadow-object backdrop:bg-midnight/60">
      <div className="relative p-5 sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="hand text-2xl text-plum">smile!</p>
            <h2 id="booth-title" className="font-heading text-2xl text-plum">{title}</h2>
          </div>
          <button type="button" data-testid="booth-close" onClick={onClose} aria-label="Close photobooth" className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-plum/40 text-plum hover:bg-plum/5">
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M4 4l12 12M16 4L4 16" /></svg>
          </button>
        </div>

        {/* the stage: live video, countdown or the developed photo */}
        <div className={`relative mx-auto mt-4 aspect-[4/3] w-full overflow-hidden rounded-2xl bg-midnight ${phase === "review" ? "hidden" : ""}`}>
          <video ref={video} muted playsInline aria-label="Live camera preview" data-testid="booth-video" className={`absolute inset-0 h-full w-full object-cover ${phase === "live" || phase === "countdown" ? "" : "hidden"}`} style={{ transform: mirror ? "scaleX(-1)" : undefined }} />
          {(phase === "intro" || phase === "requesting" || phase === "error") && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#f6d9e3] to-[#dcd3f5] p-5 text-center text-midnight">
              <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#6b3657" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 8h3l1.5-2h7L17 8h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
              <p className="max-w-[18rem] text-sm">{phase === "requesting" ? "Waiting for your browser. Choose Allow to see yourself." : phase === "error" ? "Camera is off." : "Your camera stays off until you turn it on."}</p>
            </div>
          )}
          {phase === "countdown" && (
            <div className="absolute inset-0 grid place-items-center" aria-hidden>
              <span key={count} data-testid="booth-countdown" className="font-heading text-[7rem] font-medium leading-none text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.6)]">{count}</span>
            </div>
          )}
          {flash && <div aria-hidden className="pointer-events-none absolute inset-0 bg-white" style={{ animation: "booth-flash 520ms ease-out forwards" }} />}
        </div>
        <p className="sr-only" role="status" aria-live="assertive">{phase === "countdown" ? `${count}` : phase === "review" ? "Photo taken" : ""}</p>

        {phase === "intro" && (
          <div className="mt-4 space-y-3 text-sm text-charcoal/90">
            <p>The camera is <strong>optional</strong> and only used when you ask. Nothing is recorded, nothing is uploaded, and no microphone is used. The photo stays on this device unless you choose otherwise.</p>
            {note && <p role="status" className="rounded-xl bg-plum/10 px-3 py-2 text-plum">{note}</p>}
            <div className="flex flex-wrap gap-2">
              {hasCamApi && <button type="button" data-testid="booth-start" onClick={() => void start()} className={`${btn} btn-primary`}>Turn on camera</button>}
              {upload}
              <button type="button" onClick={onClose} className={`${btn} btn-ghost`}>Cancel</button>
            </div>
          </div>
        )}
        {phase === "requesting" && (
          <div className="mt-4 flex gap-2"><button type="button" onClick={() => { stopCamera(); setPhase("intro"); }} className={`${btn} btn-ghost`}>Cancel</button></div>
        )}
        {phase === "live" && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" data-testid="booth-capture" onClick={capture} className={`${btn} btn-primary`}>Take photo</button>
            {multi && <button type="button" data-testid="booth-switch" onClick={() => void start(facing === "user" ? "environment" : "user")} className={`${btn} btn-ghost`}>Switch camera</button>}
            {upload}
            <button type="button" onClick={onClose} className={`${btn} btn-ghost`}>Cancel</button>
          </div>
        )}
        {phase === "countdown" && (
          <div className="mt-4 flex gap-2"><button type="button" onClick={cancelCountdown} className={`${btn} btn-ghost`}>Cancel countdown</button></div>
        )}
        {phase === "error" && problem && (
          <div className="mt-4 space-y-3" data-testid="booth-error" role="alert">
            <p className="font-heading text-lg text-plum">{PROBLEM[problem].title}</p>
            <p className="text-sm text-charcoal/90">{PROBLEM[problem].body}</p>
            <div className="flex flex-wrap gap-2">
              {upload}
              {hasCamApi && problem !== "badfile" && problem !== "unsupported" && <button type="button" onClick={() => void start()} className={`${btn} btn-primary`}>Try camera again</button>}
              <button type="button" onClick={onClose} className={`${btn} btn-ghost`}>Close</button>
            </div>
          </div>
        )}
        {phase === "review" && (
          <div className="mt-4 space-y-3" data-testid="booth-review">
            {/* Asset 95: the photograph sits behind the transparent frame, inside its measured aperture */}
            <div data-testid="booth-polaroid" className="relative mx-auto mt-4 w-full max-w-[19rem] rotate-[-2deg] [container-type:inline-size]" style={{ aspectRatio: "900 / 856" }}>
              <div className="absolute overflow-hidden bg-blush" style={{ left: "13.24%", top: "11.06%", width: "73.44%", height: "71.17%" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {url && <img data-testid="booth-photo" src={url} alt="Your photo in a Polaroid frame" className="h-full w-full object-cover" />}
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/assets/v5/polaroid.webp" alt="" aria-hidden width={900} height={856} className="pointer-events-none absolute inset-0 h-full w-full drop-shadow-[0_14px_14px_rgba(36,29,53,0.25)]" />
              <p className="hand absolute inset-x-[8%] flex items-center justify-center truncate text-center text-[clamp(1rem,7cqw,1.6rem)] text-plum" style={{ top: "86%", height: "11%" }}>{caption || frameCaption}</p>
            </div>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-midnight">Caption (optional)</span>
              <input data-testid="booth-caption" value={caption} maxLength={60} onChange={(e) => setCaption(e.target.value)} placeholder={frameCaption} className="w-full rounded-xl border border-plum/30 bg-white px-3 py-2.5 text-base" />
            </label>
            {note && <p role="status" data-testid="booth-note" className="rounded-xl bg-plum/10 px-3 py-2 text-sm text-plum">{note}</p>}
            <div className="flex flex-wrap gap-2">
              {mode === "studio" && saveToGift
                ? <button type="button" data-testid="booth-save" disabled={saving} onClick={() => void saveGift()} className={`${btn} btn-primary`}>{saving ? "Saving…" : "Save to My Gift"}</button>
                : <button type="button" data-testid="booth-use" onClick={use} className={`${btn} btn-primary`}>{useLabel ?? "Use This Photo"}</button>}
              <button type="button" data-testid="booth-download" onClick={() => void download()} className={`${btn} btn-ghost`}>Download Photo</button>
              <button type="button" data-testid="booth-retake" onClick={retake} className={`${btn} btn-ghost`}>Retake</button>
              <button type="button" onClick={() => { dropPhoto(); setPhase("intro"); }} className={`${btn} btn-ghost`}>Delete photo</button>
            </div>
            <p className="text-xs text-charcoal/75">
              {mode === "studio" ? "Saved photos are stored on this device with your draft. Nothing is uploaded or synchronised to the cloud."
                : mode === "recipient" ? "A souvenir for you. It stays on this device and is not sent to the person who made this gift."
                : "This is a temporary photo for this preview. It is not saved, uploaded or added to the sample."}
            </p>
          </div>
        )}
      </div>
    </dialog>
  );
}
