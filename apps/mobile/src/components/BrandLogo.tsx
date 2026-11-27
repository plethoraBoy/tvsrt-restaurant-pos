import { brandConfig } from "@restaurant-pos/brand";
import { Image, type ImageProps, type ImageStyle, type StyleProp } from "react-native";

/** Identity values from the canonical brand configuration. */
export const BRAND = {
  restaurantName: brandConfig.restaurantName,
  applicationName: brandConfig.applicationName,
  colors: brandConfig.colors,
} as const;

export type BrandLogoVariant = "full" | "symbol";
/** Describes the surrounding surface, not the ink colour. */
export type BrandLogoTheme = "light" | "dark";

const ASSETS = {
  full: {
    light: require("../../assets/brand/png/logo-dark-512.png"),
    dark: require("../../assets/brand/png/logo-white-512.png"),
  },
  symbol: {
    light: require("../../assets/brand/png/logo-symbol-dark-512.png"),
    dark: require("../../assets/brand/png/logo-symbol-white-512.png"),
  },
} as const;

// Each PNG variant is rasterized from its own exact canvas so that the crop is
// not stretched: full = 578:412, symbol = trimmed 293.5:371.
const ASPECT_RATIO: Record<BrandLogoVariant, number> = {
  full: brandConfig.source.width / brandConfig.source.height,
  symbol: brandConfig.symbol.width / brandConfig.symbol.height,
};
const DEFAULT_WIDTH = 178;

export interface BrandLogoProps extends Omit<ImageProps, "source" | "style"> {
  variant?: BrandLogoVariant;
  theme?: BrandLogoTheme;
  /** Rendered width in dp; height is derived from the official aspect ratio. */
  width?: number;
  style?: StyleProp<ImageStyle>;
}

/**
 * Reusable mobile logo primitive using the exact supplied PNG variants.
 * `theme="light"` renders the dark logo for light surfaces, and
 * `theme="dark"` renders the white logo for dark surfaces.
 */
export function BrandLogo({
  variant = "full",
  theme = "light",
  width = DEFAULT_WIDTH,
  resizeMode = "contain",
  accessible = true,
  accessibilityLabel = BRAND.restaurantName,
  style,
  ...rest
}: BrandLogoProps) {
  const height = Math.round(width / ASPECT_RATIO[variant]);

  return (
    <Image
      {...rest}
      source={ASSETS[variant][theme]}
      resizeMode={resizeMode}
      className="shrink-0"
      style={[{ width, height }, style]}
      accessible={accessible}
      accessibilityLabel={accessibilityLabel}
    />
  );
}
