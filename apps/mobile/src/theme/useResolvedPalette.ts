import { useAppTheme } from "@/providers/ThemeProvider";
import { COLOR_TOKENS, type SemanticColors } from "./tokens";

/**
 * Concrete colour values for props that React Native requires as literals
 * (icon fills, placeholderTextColor). Layout and text colours must still use
 * NativeWind semantic classes.
 */
export function useResolvedPalette(): SemanticColors {
  const { isDark } = useAppTheme();
  return isDark ? COLOR_TOKENS.dark : COLOR_TOKENS.light;
}
