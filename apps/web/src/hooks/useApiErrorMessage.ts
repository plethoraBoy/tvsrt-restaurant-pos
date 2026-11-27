"use client";

import { resolveApiMessage, type Locale } from "@restaurant-pos/shared";
import { useLocale } from "next-intl";
import { useCallback } from "react";

/**
 * Converts API/network failures into shared localized messages. Backend free
 * text is intentionally ignored so a server-side language never leaks into the
 * web UI.
 */
export function useApiErrorMessage() {
  const locale = useLocale() as Locale;
  return useCallback((error: unknown) => resolveApiMessage(locale, error), [locale]);
}
