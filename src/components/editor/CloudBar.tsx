"use client";
import Link from "next/link";
import type { useCloudSync } from "./useCloudSync";

/** Account-save status for the studio. Renders nothing unless cloud saving is configured and on. */
export function CloudBar({ cloud, localId }: { cloud: ReturnType<typeof useCloudSync>; localId: string | null }) {
  const { state } = cloud;
  const uploading = Object.entries(cloud.progress);
  const photoErrs = Object.values(cloud.photoErr).filter(Boolean);
  if (state.kind === "off") return null;
  return (
    <div className="mx-auto max-w-[1500px] px-4 pb-2 text-xs sm:px-6" aria-live="polite">
      {state.kind === "signed-out" && <p className="text-charcoal/75">Saved on this device only. <Link href="/account/sign-in?next=/gifts" className="text-plum underline">Sign in</Link> to keep your gifts in your account.</p>}
      {cloud.note && state.kind === "synced" && <p role="status" className="text-charcoal/75">{cloud.note}</p>}
      {state.kind === "syncing" && <p className="text-charcoal/75">Saving to your account…</p>}
      {state.kind === "synced" && <p className="text-charcoal/75">Saved to your account at {new Date(state.at).toLocaleTimeString()}.</p>}
      {state.kind === "offline" && <p className="text-amber-800" role="status">{state.text}</p>}
      {state.kind === "locked" && <p className="text-amber-800" role="status">This gift is published, so it can&apos;t be changed in your account. Your local copy is unaffected.</p>}
      {uploading.map(([slot, f]) => <p key={slot} className="text-charcoal/75">Uploading photo… {Math.round(f * 100)}%</p>)}
      {photoErrs.map((t, i) => <p key={i} role="alert" className="text-red-700">{t}</p>)}
      {state.kind === "conflict" && (
        <div role="alert" className="mt-1 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-midnight">
          <p className="font-medium">A newer version of this gift is in your account.</p>
          <p className="mt-1">It was changed on another device after this one last synced. Nothing has been overwritten. Use the account version, or keep your version as a separate new draft.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary !min-h-10 text-sm" onClick={() => localId && cloud.useCloudVersion(localId, state.cloud.id)}>Use the account version</button>
            <button type="button" className="btn btn-ghost !min-h-10 text-sm" onClick={() => localId && cloud.keepLocalAsNew(localId)}>Keep my version as a new draft</button>
            <button type="button" className="btn btn-ghost !min-h-10 text-sm" onClick={() => cloud.setState({ kind: "idle" })}>Keep working here for now</button>
          </div>
        </div>
      )}
    </div>
  );
}
