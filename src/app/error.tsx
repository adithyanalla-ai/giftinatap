"use client";

import Link from "next/link";

export default function GlobalRouteError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="main" className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-5 text-center">
      <h1 className="text-3xl font-medium text-midnight">Something went wrong</h1>
      <p className="mt-3 text-charcoal/75">This page could not be shown. Your drafts on this device are not affected.</p>
      <div className="mt-6 flex gap-3">
        <button type="button" onClick={reset} className="btn btn-primary">Try again</button>
        <Link href="/" className="btn btn-light">Back home</Link>
      </div>
    </main>
  );
}
