import { brand } from "@/lib/brand";
const ITEMS: [string, string][] = [
  ["What is an individual digital gift?", "One interactive gifting experience, such as an unwrapping, a scrapbook or a wedding invitation. You personalise it with names, messages and photographs, preview it, and (once publishing opens) pay once to publish it and share a private link. Every individual gift has its own listed price."],
  [`What is a ${brand.brandName} Signature Gift Pack?`, "A curated set of three individual experiences for one combined price that is lower than buying them separately. The pack page shows the exact saving, calculated from the current individual prices."],
  ["How many experiences are included in a pack?", "Exactly three. A pack is three separate gifts, not one long website."],
  ["Can the three gifts be personalised separately?", "Yes. Each experience has its own names, photographs, messages and details. There is an optional \u201cApply recipient details to all gifts\u201d action, and it never overwrites a gift without asking."],
  ["Can I prepare my gifts at different times?", "Yes. You do not have to finish all three at once. Your pack workspace and each gift draft are saved on this device so you can leave and return."],
  ["Can I preview before purchasing?", "Yes. Every experience has a real interactive sample preview, and your own gift previews in the studio. Nothing needs to be paid for to preview or to save a draft."],
  ["How do recipients open a published gift?", "Once publishing is switched on, each published gift has its own private link. The recipient opens it on any phone or computer and taps through the experience. Publishing is not active yet, so no gift can be shared today."],
  ["Is payment one-time?", "The plan is one payment per individual gift, or one payment for a whole pack. Online payment is not switched on yet, so nothing can be bought today and no prices are charged. Tax treatment is still to be confirmed."],
  ["Can I save my progress?", "Yes. Drafts, including photographs, are saved in this browser automatically. They are not uploaded and they are not synced to other devices. Clearing site data removes them. Cloud saving arrives with accounts."],
  ["When will publishing become available?", "No date has been set. Publishing needs accounts, cloud storage and online payment to be connected first. If you would like to hear when it opens, you can leave your email from the publishing screen. That is optional and sends no gift content."],
  ["Can I use my own photos?", "Yes. In the studio you can add, replace, reorder and caption photographs. They are compressed and stored in this browser only; they are not uploaded anywhere."],
  ["Can recipients reply?", "Some experiences can include an optional reply, such as a wedding RSVP, if the creator turns it on. Replies are not collected yet because the backend is not connected."],
];

export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-h" className="mx-auto max-w-3xl px-5 py-16 sm:px-8 sm:py-24">
      <h2 id="faq-h" className="text-center text-3xl font-medium text-midnight sm:text-4xl">Questions, answered honestly</h2>
      <div className="mt-8 divide-y divide-plum/15 rounded-3xl border border-plum/15 bg-white/70">
        {ITEMS.map(([q, a]) => (
          <details key={q} className="group px-5 py-1">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-3 font-medium text-midnight">
              {q}
              <span aria-hidden className="text-plum transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="pb-4 text-[0.97rem] leading-relaxed text-charcoal/80">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
