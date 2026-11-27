import { DESIGN_TOKENS, RESTAURANT_PALETTE, type ResolvedTheme } from "@restaurant-pos/configuration";

/** Runtime palette keyed by the DESIGN_TOKENS color variable names. */
export type ThemeColors = Record<keyof typeof DESIGN_TOKENS.color, string>;

const light = {
  background: RESTAURANT_PALETTE.light.background,
  foreground: RESTAURANT_PALETTE.light.foreground,
  card: RESTAURANT_PALETTE.light.card,
  cardForeground: RESTAURANT_PALETTE.light.cardForeground,
  primary: RESTAURANT_PALETTE.light.primary,
  primaryForeground: RESTAURANT_PALETTE.light.primaryForeground,
  secondary: RESTAURANT_PALETTE.light.secondary,
  muted: RESTAURANT_PALETTE.light.muted,
  mutedForeground: RESTAURANT_PALETTE.light.mutedForeground,
  subtle: RESTAURANT_PALETTE.light.subtle,
  accent: RESTAURANT_PALETTE.light.accent,
  destructive: RESTAURANT_PALETTE.light.destructive,
  border: RESTAURANT_PALETTE.light.border,
  input: RESTAURANT_PALETTE.light.input,
  ring: RESTAURANT_PALETTE.light.ring,
  success: RESTAURANT_PALETTE.light.success,
  warning: RESTAURANT_PALETTE.light.warning,
  info: RESTAURANT_PALETTE.light.info,
} satisfies ThemeColors;

const dark = {
  background: RESTAURANT_PALETTE.dark.background,
  foreground: RESTAURANT_PALETTE.dark.foreground,
  card: RESTAURANT_PALETTE.dark.card,
  cardForeground: RESTAURANT_PALETTE.dark.cardForeground,
  primary: RESTAURANT_PALETTE.dark.primary,
  primaryForeground: RESTAURANT_PALETTE.dark.primaryForeground,
  secondary: RESTAURANT_PALETTE.dark.secondary,
  muted: RESTAURANT_PALETTE.dark.muted,
  mutedForeground: RESTAURANT_PALETTE.dark.mutedForeground,
  subtle: RESTAURANT_PALETTE.dark.subtle,
  accent: RESTAURANT_PALETTE.dark.accent,
  destructive: RESTAURANT_PALETTE.dark.destructive,
  border: RESTAURANT_PALETTE.dark.border,
  input: RESTAURANT_PALETTE.dark.input,
  ring: RESTAURANT_PALETTE.dark.ring,
  success: RESTAURANT_PALETTE.dark.success,
  warning: RESTAURANT_PALETTE.dark.warning,
  info: RESTAURANT_PALETTE.dark.info,
} satisfies ThemeColors;

export const THEME_PALETTES: Record<ResolvedTheme, ThemeColors> = { light, dark };

/** Radii mirror the shared web/SPA token scale. */
export const THEME_RADII = { sm: 8, md: 10, lg: 14, xl: 16 } as const;
export const THEME_SPACING = { page: 16, panel: 12, card: 14 } as const;

export function paletteFor(theme: ResolvedTheme): ThemeColors {
  return THEME_PALETTES[theme];
}
