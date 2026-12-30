import Link from "next/link";
import { Wordmark } from "@/components/ui/Wordmark";
import { siteConfig } from "@/lib/site-config";
import { OCCASIONS, TEMPLATES } from "@/lib/templates/registry";
import { FilterLink } from "./FilterLink";

export function Footer() {
  const { email, phone, instagram } = siteConfig.contact;
  const hasContact = Boolean(email || phone || instagram);
  return (
    <footer className="on-dark bg-midnight text-ivory">
      <div className="mx-auto grid max-w-7xl gap-12 px-5 py-16 sm:px-8 md:grid-cols-[1.3fr_1fr_1fr_1fr]">
        <div>
          <Wordmark tone="ivory" imgClassName="h-12 sm:h-14" />
          <p className="mt-4 max-w-xs font-heading text-lg italic text-ivory/80">{siteConfig.tagline}</p>
        </div>

        <nav aria-label="Occasions">
          <h2 className="font-body text-xs font-medium uppercase tracking-[0.2em] text-gold">Occasions</h2>
          <ul className="mt-4 space-y-2 text-[0.95rem] text-ivory/80">
            {OCCASIONS.filter((o) => TEMPLATES.some((t) => t.occasions.includes(o.id))).map((o) => (
              <li key={o.id}>
                <FilterLink occasion={o.id} className="inline-block py-1 hover:text-gold">
                  {o.label}
                </FilterLink>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Explore">
          <h2 className="font-body text-xs font-medium uppercase tracking-[0.2em] text-gold">Explore</h2>
          <ul className="mt-4 space-y-2 text-[0.95rem] text-ivory/80">
            <li><Link href="/create" className="inline-block py-1 hover:text-gold">Explore Gifts</Link></li>
            <li><Link href="/packs" className="inline-block py-1 hover:text-gold">Gift packs</Link></li>
            <li><Link href="/about" className="inline-block py-1 hover:text-gold">About us</Link></li>
            <li><Link href="/#how-it-works" className="inline-block py-1 hover:text-gold">How It Works</Link></li>
            <li><Link href="/#faq" className="inline-block py-1 hover:text-gold">FAQ</Link></li>
            <li><Link href="/gifts" className="inline-block py-1 hover:text-gold">My gifts</Link></li>
            <li><Link href="/privacy" className="inline-block py-1 hover:text-gold">Privacy Policy</Link></li>
            <li><Link href="/terms" className="inline-block py-1 hover:text-gold">Terms of Service</Link></li>
            <li><Link href="/refunds" className="inline-block py-1 hover:text-gold">Refunds and cancellation</Link></li>
            <li><Link href="/contact" className="inline-block py-1 hover:text-gold">Support</Link></li>
            <li><Link href="/report" className="inline-block py-1 hover:text-gold">Report content</Link></li>
            <li><Link href="/data-deletion" className="inline-block py-1 hover:text-gold">Data deletion</Link></li>
            <li><Link href="/digital-delivery" className="inline-block py-1 hover:text-gold">Digital delivery</Link></li>
            <li><Link href="/media-privacy" className="inline-block py-1 hover:text-gold">Media privacy</Link></li>
            <li><Link href="/support-policy" className="inline-block py-1 hover:text-gold">Support policy</Link></li>
            <li><Link href="/cookies" className="inline-block py-1 hover:text-gold">Cookies and analytics</Link></li>
          </ul>
        </nav>

        <div>
          <h2 className="font-body text-xs font-medium uppercase tracking-[0.2em] text-gold">Contact</h2>
          <ul className="mt-4 space-y-2 text-[0.95rem] text-ivory/80">
            {email && <li><a href={`mailto:${email}`} className="inline-block py-1 hover:text-gold">{email}</a></li>}
            {phone && <li><a href={`tel:${phone.replace(/\s/g, "")}`} className="inline-block py-1 hover:text-gold">{phone}</a></li>}
            {instagram && <li><a href={instagram} rel="noopener noreferrer" target="_blank" className="inline-block py-1 hover:text-gold">Instagram</a></li>}
            {!hasContact && <li className="text-ivory/60">Contact details are pending. See <Link href="/contact" className="underline">Support</Link>.</li>}
          </ul>
        </div>
      </div>
      <div className="border-t border-ivory/10">
        <p className="mx-auto max-w-7xl px-5 py-6 text-xs text-ivory/55 sm:px-8">
          © {new Date().getFullYear()} {siteConfig.name}. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
