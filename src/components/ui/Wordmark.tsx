import Image from "next/image";
import Link from "next/link";
import { brand } from "@/lib/brand";

/**
 * The approved Tap For Surprise logo. It is a bitmap derived from the approved artwork (never redrawn), shown at its
 * intrinsic proportions. `tone="ivory"` uses the light version for dark backgrounds. `withMark={false}` is not offered:
 * the symbol and wordmark are only ever shown together in the lockup, or the symbol alone via <BrandSymbol />.
 */
export function Wordmark({
  className = "",
  tone = "plum",
  href = "/",
  imgClassName = "h-10 sm:h-11 lg:h-12",
  priority = false,
}: {
  className?: string;
  tone?: "plum" | "ivory";
  href?: string | null;
  imgClassName?: string;
  priority?: boolean;
}) {
  const src = tone === "ivory" ? brand.brandLogoLightSmall : brand.brandLogoSmall;
  const img = (
    <Image
      src={src}
      alt={href === null ? brand.brandName : ""}
      width={537}
      height={140}
      unoptimized
      priority={priority}
      className={`w-auto select-none ${imgClassName}`}
      draggable={false}
    />
  );
  if (href === null) return <span className={`inline-flex items-center ${className}`}>{img}</span>;
  // The link's accessible name is the brand; the picture inside is decorative so it is not announced twice.
  return (
    <Link href={href} aria-label={`${brand.brandName} home`} data-testid="brand-logo" className={`inline-flex shrink-0 items-center ${className}`}>
      {img}
    </Link>
  );
}

/** Symbol only (T ribbon, hidden heart, sparkle): for compact places such as the workspace chooser and empty states. */
export function BrandSymbol({ className = "h-12", tone = "plum", label }: { className?: string; tone?: "plum" | "ivory"; label?: string }) {
  return (
    <Image
      src={tone === "ivory" ? "/brand/symbol-light-sm.webp" : brand.brandIconSmall}
      alt={label ?? ""}
      aria-hidden={label ? undefined : true}
      width={186}
      height={160}
      unoptimized
      className={`w-auto select-none ${className}`}
      draggable={false}
    />
  );
}
