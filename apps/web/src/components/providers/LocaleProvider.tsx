"use client";

import { MESSAGES, POS_TIME_ZONE, type Locale } from "@restaurant-pos/shared";
import { NextIntlClientProvider } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";
import Providers from "@/components/providers/Providers";
import { LOCALE_CHANGE_EVENT, syncDesktopLocale } from "@/lib/locale";

/**
 * Keeps one client-side locale state for the whole web app. Both catalogs are
 * available up front, so switching is immediate and still works offline; the
 * URL is updated separately for persistence and deep links.
 */
export default function LocaleProvider({
  initialLocale,
  children,
}: {
  initialLocale: Locale;
  children: ReactNode;
}) {
  const [locale, setLocale] = useState<Locale>(initialLocale);

  useEffect(() => {
    const onLocaleChange = (event: Event) => {
      const detail = (event as CustomEvent<Locale>).detail;
      if (detail === "en" || detail === "ta") setLocale(detail);
    };
    window.addEventListener(LOCALE_CHANGE_EVENT, onLocaleChange);
    syncDesktopLocale(locale);
    document.documentElement.lang = locale;
    return () => window.removeEventListener(LOCALE_CHANGE_EVENT, onLocaleChange);
  }, [locale]);

  return (
    <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]} timeZone={POS_TIME_ZONE}>
      <Providers>{children}</Providers>
    </NextIntlClientProvider>
  );
}
