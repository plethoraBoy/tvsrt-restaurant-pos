import type { CSSProperties } from "react";
import { BRAND, BrandImage, type BrandSurface } from "./BrandLogo";
import { cn } from "@/lib/cn";

export type BrandMarkProps = {
  /** Rendered width in pixels; height follows the official symbol aspect ratio. */
  size?: number;
  /** Alias for `size`, useful alongside BrandLogo's `width` prop. */
  width?: number;
  surface?: BrandSurface;
  className?: string;
  imageClassName?: string;
  alt?: string;
  loading?: "eager" | "lazy";
};

/** Compact symbol-only brand mark for chrome, loading and error states. */
export default function BrandMark({
  size = 32,
  width,
  surface = "auto",
  className,
  imageClassName,
  alt = `${BRAND.restaurantName} symbol`,
  loading = "lazy",
}: BrandMarkProps) {
  return (
    <BrandImage
      surface={surface}
      alt={alt}
      loading={loading}
      className={cn("aspect-[var(--brand-aspect)] w-[var(--brand-width)] leading-none", className)}
      imageClassName={imageClassName}
      // The caller's pixel width is dynamic; expose it as a CSS variable and
      // let the utility classes own layout instead of a static inline style.
      style={{
        "--brand-width": `${width ?? size}px`,
        "--brand-aspect": String(BRAND.symbolAspectRatio),
      } as CSSProperties}
      onLightSrc={BRAND.assets.symbolOnLight}
      onDarkSrc={BRAND.assets.symbolOnDark}
    />
  );
}
