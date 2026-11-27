import { resolveApiMessage, type Locale } from "@restaurant-pos/shared";

/** Localized API error message for callers that do not use the React hook. */
export function apiErrorMessage(error: unknown, locale: Locale): string {
  return resolveApiMessage(locale, error);
}
