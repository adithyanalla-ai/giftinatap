/**
 * The one place for customer-facing brand strings and logo paths (V5.6).
 *
 * Do NOT use this for internal identifiers. Storage keys (`giat:*`), the IndexedDB name (`giftinatap`), the npm package
 * name, the Supabase project and bucket names, calendar UIDs and similar technical names keep their original values so
 * nothing already saved on a customer's device or in the database is lost. See docs/v5.6-tap-for-surprise-rebrand.md.
 */
export const brand = {
  brandName: "Tap For Surprise",
  shortBrandName: "Tap For Surprise",
  /** Unchanged: the previously approved tagline. */
  brandTagline: "A little tap. A big surprise.",
  /** Horizontal lockup (symbol + wordmark), transparent. Original full-size file; `-sm` is the 2x web rendition. */
  brandLogo: "/brand/logo-horizontal.webp",
  brandLogoSmall: "/brand/logo-horizontal-sm.webp",
  brandLogoLight: "/brand/logo-horizontal-light.webp",
  brandLogoLightSmall: "/brand/logo-horizontal-light-sm.webp",
  /** Stacked logo, transparent. */
  brandLogoStacked: "/brand/logo-stacked.webp",
  /** Symbol only (T ribbon, hidden heart, sparkle). */
  brandIcon: "/brand/symbol.webp",
  brandIconSmall: "/brand/symbol-sm.webp",
  brandIconLight: "/brand/symbol-light.webp",
  /** Intrinsic sizes, so images reserve space and are never stretched. */
  size: {
    horizontal: { width: 1281, height: 360 },
    symbol: { width: 598, height: 515 },
    stacked: { width: 1100, height: 727 },
  },
} as const;

/** Possessive/short forms used in running text, so sentences stay natural. */
export const brandPossessive = `${brand.brandName}’s`;
