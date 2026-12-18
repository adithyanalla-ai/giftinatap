"use client";

import Link from "next/link";
import type { OccasionId } from "@/lib/templates/types";

/** Link to the collection that also applies an occasion filter. */
export function FilterLink({
  occasion,
  className,
  children,
}: {
  occasion: OccasionId | "all";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href="/#collection"
      className={className}
      onClick={() => window.dispatchEvent(new CustomEvent("giat:filter", { detail: occasion }))}
    >
      {children}
    </Link>
  );
}
