import Image from "next/image";
import { ASSETS, type AssetKey } from "@/lib/assets";
import sprites from "@/lib/sprites.json";

interface ArtProps {
  asset: AssetKey;
  sizes: string;
  className?: string;
  style?: React.CSSProperties;
  priority?: boolean;
  /** Pass an empty string for purely decorative imagery. */
  alt?: string;
  quality?: number;
  draggable?: boolean;
}

/** Registry-backed image: real dimensions, responsive sizes, lazy by default. */
export function Art({ asset, sizes, className, style, priority, alt, quality = 80 }: ArtProps) {
  const a = ASSETS[asset];
  return (
    <Image
      src={a.src}
      width={a.width}
      height={a.height}
      alt={alt ?? a.alt}
      sizes={sizes}
      priority={priority}
      quality={quality}
      draggable={false}
      className={className}
      style={style}
    />
  );
}

type SpriteName = keyof typeof sprites;

interface SpriteProps {
  name: string; // e.g. "el-star-gold" or "balloon-pink"
  className?: string;
  style?: React.CSSProperties;
  sizes?: string;
}

/** Individual element cropped from the balloon / celebration sheets (decorative). */
export function Sprite({ name, className, style, sizes = "120px" }: SpriteProps) {
  const dims = sprites[name as SpriteName];
  if (!dims) return null;
  return (
    <Image
      src={`/assets/sprites/${name}.webp`}
      width={dims[0]}
      height={dims[1]}
      alt=""
      aria-hidden
      sizes={sizes}
      quality={80}
      draggable={false}
      className={className}
      style={style}
    />
  );
}

export const spriteSize = (name: string): [number, number] =>
  (sprites[name as SpriteName] as [number, number] | undefined) ?? [1, 1];
