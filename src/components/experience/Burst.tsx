"use client";

const PALETTE = ["#FFB8A0", "#DCD3F5", "#F6D9E3", "#E2BC76", "#6B3657", "#FFF8F0"];

/** Small radial particle burst (CSS only). Remount with a new `key` to replay. */
export function Burst({ count = 14, spread = 60, className = "" }: { count?: number; spread?: number; className?: string }) {
  return (
    <span aria-hidden className={`pointer-events-none absolute ${className}`}>
      {Array.from({ length: count }).map((_, k) => {
        const ang = (k / count) * Math.PI * 2 + (k % 2) * 0.2;
        const dist = spread * (0.65 + (k % 3) * 0.22);
        return (
          <span
            key={k}
            className="absolute -ml-1 -mt-1 h-2 w-2 rounded-full"
            style={{
              background: PALETTE[k % PALETTE.length],
              borderRadius: k % 3 === 0 ? "1px" : "999px",
              ["--tx" as string]: `${Math.cos(ang) * dist}px`,
              ["--ty" as string]: `${Math.sin(ang) * dist - 10}px`,
              ["--tr" as string]: `${k * 47}deg`,
              animation: "confetti-burst .85s ease-out forwards",
            }}
          />
        );
      })}
    </span>
  );
}
