import type { AppearanceMode, ResolvedTheme } from "@restaurant-pos/configuration";
import { useColorScheme } from "react-native";
import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import * as SystemUI from "expo-system-ui";
import { paletteFor, THEME_RADII, THEME_SPACING, type ThemeColors } from "@/lib/theme";
import { usePreferencesStore } from "@/stores/preferences";

interface ThemeContextValue {
  appearance: AppearanceMode;
  resolvedTheme: ResolvedTheme;
  isDark: boolean;
  colors: ThemeColors;
  radii: typeof THEME_RADII;
  spacing: typeof THEME_SPACING;
  setAppearance: (appearance: AppearanceMode) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const appearance = usePreferencesStore((state) => state.appearance);
  const setAppearance = usePreferencesStore((state) => state.setAppearance);
  const systemScheme = useColorScheme() ?? "light";
  const resolvedTheme: ResolvedTheme = appearance === "system" ? systemScheme : appearance;
  const isDark = resolvedTheme === "dark";

  useEffect(() => {
    try {
      void SystemUI.setBackgroundColorAsync(paletteFor(resolvedTheme).background);
    } catch {
      // SystemUI is unavailable on web; ignore.
    }
  }, [resolvedTheme]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      appearance,
      resolvedTheme,
      isDark,
      colors: paletteFor(resolvedTheme),
      radii: THEME_RADII,
      spacing: THEME_SPACING,
      setAppearance,
    }),
    [appearance, resolvedTheme, isDark, setAppearance],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useAppTheme must be used inside ThemeProvider");
  return value;
}
