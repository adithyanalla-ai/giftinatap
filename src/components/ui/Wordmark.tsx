import Link from "next/link";

/** Heart-bow gift mark, drawn as SVG so it stays crisp at any size. */
export function GiftMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true" focusable="false">
      <path
        d="M24 19.5c-2.6-6.6-12.5-5.8-12.5 1.6 0 5.2 7.2 9 12.5 13.4 5.3-4.4 12.5-8.2 12.5-13.4 0-7.4-9.9-8.2-12.5-1.6z"
        fill="#6B3657"
      />
      <path d="M26.5 22.3c3.2-2 6.5-2.4 8.4-1.6" stroke="#FFF8F0" strokeWidth="1.2" strokeLinecap="round" fill="none" opacity=".35" />
      <path d="M9 32.5c1.6-3.2 5.4-4.6 15-3.6 9.200 1 13.500 1.800 15.500 4.100V43c0 1.500-1.200 2.500-2.700 2.500H12c-1.600 0-3-1-3-2.700z" fill="#6B3657" />
      <path d="M12 41.800c6-6.300 16.500-9.100 26.500-7.900l-.2 2.900c-9.700-.8-18.800 1.600-25 7.200z" fill="#FFB8A0" />
      <path d="M38.500 8.500l1.200 2.700 2.800 1.100-2.800 1.100-1.200 2.800-1.100-2.800-2.800-1.100 2.800-1.100z" fill="#E2BC76" />
    </svg>
  );
}

export function Wordmark({
  className = "",
  tone = "plum",
  href = "/",
  withMark = true,
}: {
  className?: string;
  tone?: "plum" | "ivory";
  href?: string | null;
  withMark?: boolean;
}) {
  const main = tone === "ivory" ? "text-ivory" : "text-plum";
  const accent = tone === "ivory" ? "text-gold" : "text-[#8e2c58]";
  const inner = (
    <>
      {withMark && <GiftMark />}
      <span className={`font-heading text-[1.3rem] font-semibold sm:text-[1.55rem] leading-none tracking-[-0.02em] ${main}`}>
        GiftInA<span className={accent}>Tap</span>
      </span>
    </>
  );
  if (href === null) return <span className={`inline-flex items-center gap-2 ${className}`}>{inner}</span>;
  return (
    <Link href={href} aria-label="GiftInATap home" className={`inline-flex items-center gap-2 ${className}`}>
      {inner}
    </Link>
  );
}
