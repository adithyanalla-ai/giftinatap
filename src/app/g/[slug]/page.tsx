import type { Metadata } from "next";
import Link from "next/link";
import { Art } from "@/components/ui/Art";
import { RecipientView } from "@/components/gifts/RecipientView";
import { recipientRepository } from "@/lib/server/repository";
import type { RecipientUnavailable } from "@/lib/gifts/types";
import { brand } from "@/lib/brand";

/** Never indexed, and metadata never contains private names, messages or photos. */
export const metadata: Metadata = {
  title: "A gift for you",
  description: "Someone made you a little interactive gift.",
  robots: { index: false, follow: false, nocache: true },
  openGraph: { title: "A gift for you", description: "Someone made you a little interactive gift. Tap to open.", images: [{ url: "/og.jpg", width: 1200, height: 630, alt: brand.brandName }] },
  referrer: "no-referrer",
};
export const dynamic = "force-dynamic";

const COPY: Record<RecipientUnavailable, { title: string; body: string }> = {
  invalid: { title: "This link does not look right", body: "It may have been cut short when it was shared. Ask the sender to send it again." },
  not_found: { title: "We couldn't find this gift", body: "The link may be mistyped, or the gift may no longer exist. Ask the sender to check." },
  unpublished: { title: "This gift isn't available right now", body: "The sender has paused it. They can turn it back on whenever they like." },
  deleted: { title: "This gift has been removed", body: "The sender deleted it. If you were expecting something, you can ask them about it." },
  expired: { title: "This gift has expired", body: "The sender set it to be available for a limited time, and that time has passed." },
  unconfigured: { title: "Gifts can't be opened here yet", body: "Sharing is not switched on yet, so there is nothing to show at this link. If someone sent it to you, please ask them to try again later." },
  network: { title: "We couldn't load this gift", body: "Something went wrong on our side. Please try again in a moment." },
};

export default async function RecipientPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const repo = recipientRepository();
  const res = await repo.getRecipientGift(slug);
  // Only a real published gift can collect RSVPs; fixture/demo links never write to the database.
  if (res.ok) return <RecipientView templateId={res.gift.templateId} content={res.gift.content} rsvpSlug={repo.kind === "supabase" ? slug : undefined} />;
  const c = COPY[res.reason];
  return (
    <main id="main" className="flex min-h-screen flex-col items-center justify-center px-6 py-12 text-center" style={{ background: "linear-gradient(180deg,#fff8f0 0%,#f6e4ea 60%,#ece4f8 100%)" }} data-gift-state={res.reason}>
      <div className="w-40 sm:w-48"><Art asset="bunny" alt="" sizes="192px" priority className="h-auto w-full drop-shadow-[0_16px_16px_rgba(107,54,87,0.2)]" /></div>
      <h1 className="mt-6 text-3xl font-medium text-midnight sm:text-4xl">{c.title}</h1>
      <p className="mt-3 max-w-md text-charcoal/80">{c.body}</p>
      <Link href="/" className="btn btn-primary mt-8">Visit {brand.brandName}</Link>
    </main>
  );
}
