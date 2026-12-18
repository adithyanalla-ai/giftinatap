import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Gift not available",
  robots: { index: false, follow: false },
};

/** Recipient route. Real gifts load here once a backend implements docs/backend-contract.md. */
export default function SharedGift() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-ivory px-6 text-center">
      <h1 className="text-3xl font-medium text-midnight">This gift link is not available yet</h1>
      <p className="mt-3 max-w-md text-charcoal/70">Sharing is not switched on, so there is nothing to show here. If someone sent you this link, please ask them to check with you again later.</p>
      <Link href="/" className="btn btn-primary mt-8">Visit GiftInATap</Link>
    </main>
  );
}
