import { envSrc, envSrcSet, type EnvName } from "@/lib/v5";

/** Full-bleed illustrated environment. Decorative (alt empty); never intercepts input. */
export function Env({ name, priority = false, className = "", position = "50% 60%", style }: { name: EnvName; priority?: boolean; className?: string; position?: string; style?: React.CSSProperties }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={envSrc(name, 1080)}
      srcSet={envSrcSet(name)}
      sizes="100vw"
      alt=""
      aria-hidden
      width={1448}
      height={1086}
      decoding={priority ? "sync" : "async"}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      draggable={false}
      className={`pointer-events-none absolute inset-0 -z-10 h-full w-full select-none object-cover ${className}`}
      style={{ objectPosition: position, ...style }}
    />
  );
}
