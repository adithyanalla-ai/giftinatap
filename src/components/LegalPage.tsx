import Link from "next/link";
import { Wordmark } from "@/components/ui/Wordmark";

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-ivory">
      <header className="border-b border-plum/10">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
          <Wordmark />
          <Link href="/" className="text-sm text-plum underline-offset-4 hover:underline">
            Back to home
          </Link>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-3xl px-5 py-14">
        <h1 className="text-4xl font-medium text-midnight">{title}</h1>
        <p className="mt-3 rounded-xl border border-gold/50 bg-gold/10 px-4 py-3 text-sm text-charcoal/80">
          Draft for business review. This text describes how the site works today and must be checked by the business owner
          (and a legal professional) before launch. It is not legally final.
        </p>
        <div className="mt-8 space-y-5 text-charcoal/85 [&_h2]:mt-10 [&_h2]:text-2xl [&_h2]:text-plum [&_li]:ml-5 [&_li]:list-disc">
          {children}
        </div>
      </main>
    </div>
  );
}

/** Marks a detail only the business owner can supply. Visible on purpose so nothing is mistaken for an approved term. */
export function Pending({ children }: { children: React.ReactNode }) {
  return (
    <span data-testid="owner-pending" className="inline-block rounded-lg border border-dashed border-plum/40 bg-lavender/40 px-3 py-2 text-sm text-plum">
      <strong>Owner to confirm:</strong> {children}
    </span>
  );
}
