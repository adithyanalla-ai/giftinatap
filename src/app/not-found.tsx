import Link from "next/link";
import { Wordmark } from "@/components/ui/Wordmark";

export default function NotFound() {
  return (
    <main id="main" className="flex min-h-screen flex-col items-center justify-center gap-6 bg-ivory px-6 text-center">
      <Wordmark />
      <h1 className="text-4xl font-medium text-midnight">This page has wandered off.</h1>
      <p className="max-w-md text-charcoal/75">The surprise you are looking for is not here, but plenty more are waiting.</p>
      <Link href="/#collection" className="btn btn-primary">
        Explore Gifts
      </Link>
    </main>
  );
}
