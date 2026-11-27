import { vars } from "nativewind";
import { COLOR_TOKENS, type SemanticColors, type ThemeMode } from "./tokens";

/**
 * NativeWind custom values: applying one of these style objects to a View
 * switches every `bg-primary`, `text-muted`, `border-border`, ... in its
 * subtree. The names match the CSS variables in global.css / tailwind.config.
 */
export function themeVariablesFor(palette: SemanticColors) {
  const isLight = palette === COLOR_TOKENS.light;
  return vars({
    "--background": palette.background,
    "--foreground": palette.foreground,
    "--surface": palette.surface,
    "--surface-raised": palette.surfaceRaised,
    "--card": palette.card,
    "--card-foreground": palette.cardForeground,
    "--primary": palette.primary,
    "--primary-foreground": palette.primaryForeground,
    "--primary-hover": palette.primaryHover,
    "--primary-light": isLight ? "#e6f4f5" : "#123b3a",
    "--secondary": palette.secondary,
    "--muted": palette.muted,
    "--muted-foreground": palette.mutedForeground,
    "--border": palette.border,
    "--input": palette.input,
    "--ring": palette.ring,
    "--success": palette.success,
    "--warning": palette.warning,
    "--danger": palette.danger,
    "--destructive": palette.danger,
    "--info": palette.info,
  });
}

export const LIGHT_THEME_VARS = themeVariablesFor(COLOR_TOKENS.light);
export const DARK_THEME_VARS = themeVariablesFor(COLOR_TOKENS.dark);

export function themeVars(mode: ThemeMode) {
  return mode === "dark" ? DARK_THEME_VARS : LIGHT_THEME_VARS;
}
