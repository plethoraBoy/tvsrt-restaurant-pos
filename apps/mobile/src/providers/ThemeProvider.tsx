import type { AppearanceMode, ResolvedTheme } from "@restaurant-pos/configuration";
import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import * as SystemUI from "expo-system-ui";
import { usePreferencesStore } from "@/stores/preferences";
import { COLOR_TOKENS } from "@/theme/tokens";

interface ThemeContextValue {
  appearance: AppearanceMode;
  resolvedTheme: ResolvedTheme;
  isDark: boolean;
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
      void SystemUI.setBackgroundColorAsync(COLOR_TOKENS[resolvedTheme].background);
    } catch {
      // SystemUI is unavailable on web; ignore.
    }
  }, [resolvedTheme]);

  const value = useMemo<ThemeContextValue>(
    () => ({ appearance, resolvedTheme, isDark, setAppearance }),
    [appearance, resolvedTheme, isDark, setAppearance],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useAppTheme must be used inside ThemeProvider");
  return value;
}
