import type { TemplateMeta } from "@/lib/templates/types";

/** Responsive 4:3 product thumbnail. Pre-optimised WebP at 480/800/1200px; the alt text is the registry's description. */
export function Thumb({ template, sizes, priority = false, className = "", alt }: { template: TemplateMeta; sizes: string; priority?: boolean; className?: string; alt?: string }) {
  const t = template.thumbnail;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- pre-optimised static WebP with explicit srcSet
    <img
      src={t.src}
      srcSet={t.srcSet}
      sizes={sizes}
      width={t.width}
      height={t.height}
      alt={alt ?? t.alt}
      data-protect=""
      draggable={false}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      className={`block aspect-[4/3] h-auto w-full object-cover ${className}`}
    />
  );
}
