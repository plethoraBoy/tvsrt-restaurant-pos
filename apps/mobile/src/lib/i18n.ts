import {
  localeDisplayName,
  translate as translateShared,
  type Locale,
  type TranslationKey,
} from "@restaurant-pos/shared";

export type { Locale, TranslationKey };

/** Mobile translation delegates to the single shared catalog implementation. */
export function translate(
  locale: Locale,
  key: TranslationKey | (string & {}),
  params?: Record<string, string | number>,
): string {
  return translateShared(locale, key, params);
}

/** Endonyms come from `languages.en` / `languages.ta`, not a second hardcoded map. */
export const LOCALE_DISPLAY_NAMES: Record<Locale, string> = {
  en: localeDisplayName("en"),
  ta: localeDisplayName("ta"),
};
