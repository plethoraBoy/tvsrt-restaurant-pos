/* eslint-disable @next/next/no-img-element -- Supplied SVG assets are local and must keep their intrinsic aspect ratio. */
import type { CSSProperties } from "react";
import { brandConfig, webBrandAsset } from "@restaurant-pos/brand";
import { cn } from "@/lib/cn";

/**
 * Web view of the canonical brand config. Asset files live in
 * `apps/web/public/brand/` after `yarn workspace @restaurant-pos/brand sync:assets`.
 */
export const BRAND = {
  restaurantName: brandConfig.restaurantName,
  applicationName: brandConfig.applicationName,
  shortName: brandConfig.shortName,
  tagline: brandConfig.tagline,
  aspectRatio: brandConfig.source.aspectRatio,
  symbolAspectRatio: brandConfig.symbol.aspectRatio,
  assets: {
    // "OnLight" assets are dark-ink logos for light surfaces, and vice versa.
    fullOnLight: webBrandAsset("fullDark"),
    fullOnDark: webBrandAsset("fullWhite"),
    symbolOnLight: webBrandAsset("symbolDark"),
    symbolOnDark: webBrandAsset("symbolWhite"),
    favicon: webBrandAsset("favicon"),
    faviconIco: webBrandAsset("faviconIco"),
    appIcon: webBrandAsset("appIcon"),
    notificationIcon: webBrandAsset("notificationIcon"),
    print: webBrandAsset("print"),
  },
} as const;

/** `light`/`dark` describe the surface the logo sits on, not the logo ink. */
export type BrandSurface = "auto" | "light" | "dark";

type BrandImageProps = {
  onLightSrc: string;
  onDarkSrc: string;
  surface?: BrandSurface;
  alt: string;
  className?: string;
  imageClassName?: string;
  style?: CSSProperties;
  loading?: "eager" | "lazy";
};

/**
 * Renders the supplied light/dark logo variants without stretching them. The
 * wrapper reserves the source aspect ratio and each image uses object-contain.
 */
export function BrandImage({
  onLightSrc,
  onDarkSrc,
  surface = "auto",
  alt,
  className,
  imageClassName,
  style,
  loading = "lazy",
}: BrandImageProps) {
  const imageClass = cn(
    "absolute inset-0 h-full w-full object-contain",
    imageClassName,
  );
  const imageProps = { loading, decoding: "async" as const };

  return (
    <span className={cn("relative inline-block shrink-0 align-middle", className)} style={style}>
      {surface === "light" ? (
        <img src={onLightSrc} alt={alt} className={imageClass} {...imageProps} />
      ) : surface === "dark" ? (
        <img src={onDarkSrc} alt={alt} className={imageClass} {...imageProps} />
      ) : (
        <>
          <img src={onLightSrc} alt={alt} className={cn(imageClass, "dark:hidden")} {...imageProps} />
          <img src={onDarkSrc} alt={alt} className={cn(imageClass, "hidden dark:block")} {...imageProps} />
        </>
      )}
    </span>
  );
}

export type BrandLogoProps = Omit<
  BrandImageProps,
  "onLightSrc" | "onDarkSrc" | "alt"
> & {
  /** Rendered width in pixels; height follows the official logo aspect ratio. */
  width?: number;
  alt?: string;
};

export default function BrandLogo({
  width = 128,
  className,
  style,
  alt = `${BRAND.restaurantName} logo`,
  ...rest
}: BrandLogoProps) {
  return (
    <BrandImage
      {...rest}
      alt={alt}
      className={cn("aspect-[var(--brand-aspect)] w-[var(--brand-width)]", className)}
      // Width comes from the caller, so it is passed as a CSS variable; the
      // Tailwind classes own the layout. The source aspect ratio is a config
      // value rather than a token bypass.
      style={{ "--brand-width": `${width}px`, "--brand-aspect": String(BRAND.aspectRatio), ...style } as CSSProperties}
      onLightSrc={BRAND.assets.fullOnLight}
      onDarkSrc={BRAND.assets.fullOnDark}
    />
  );
}
