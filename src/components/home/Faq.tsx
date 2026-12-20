const ITEMS: [string, string][] = [
  ["What is GiftInATap?", "GiftInATap lets you turn a message, photographs and a little story into an interactive digital gift that opens like a small experience, instead of a plain text or card."],
  ["How do I create a gift?", "Pick an experience from the collection, then follow the guided studio: details, messages, photographs, anything specific to that experience, and style. You can preview it as you go."],
  ["Can I preview before paying?", "Yes. Every experience has a full sample preview, and your own gift previews live in the studio. Checkout is not open yet, so nothing can be paid for today."],
  ["Can I use my own photos?", "Yes. In the studio you can add, replace, reorder and caption photographs. Right now they are compressed and stored in this browser only, on this device. They are not uploaded anywhere."],
  ["How do I share a gift?", "Sharing opens once publishing is switched on. Then you will get a private link to copy, send on WhatsApp or turn into a QR code. Until then, gifts remain drafts on your device."],
  ["Can I edit a gift after publishing?", "Drafts can be edited at any time. How edits to a published gift work will be confirmed when publishing launches."],
  ["Can recipients reply?", "Some experiences can include an optional reply, such as a wedding RSVP, only if the creator turns it on. Replies are not collected yet because the backend is not connected."],
  ["Does it work on mobile?", "Yes. The experiences and the studio are designed for phones first and scale up to larger screens."],
  ["When will payments open?", "Payments are not live yet. No prices are shown until the owner confirms them, and nothing can be bought today."],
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
