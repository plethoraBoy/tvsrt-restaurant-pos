import type { Locale } from "@restaurant-pos/configuration";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { LOCALE_DISPLAY_NAMES, translate } from "@/lib/i18n";
import { usePreferencesStore } from "@/stores/preferences";

export type TranslateFunction = (
  key: string,
  params?: Record<string, string | number>,
) => string;

interface LocaleContextValue {
  locale: Locale;
  t: TranslateFunction;
  localeDisplayName: string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const locale = usePreferencesStore((state) => state.locale);

  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      t: (key, params) => translate(locale, key, params),
      localeDisplayName: LOCALE_DISPLAY_NAMES[locale],
    }),
    [locale],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleContextValue {
  const value = useContext(LocaleContext);
  if (!value) throw new Error("useLocale must be used inside LocaleProvider");
  return value;
}

export function useT(): TranslateFunction {
  return useLocale().t;
}
