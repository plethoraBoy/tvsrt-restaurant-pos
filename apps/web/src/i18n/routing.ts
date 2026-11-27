import { DEFAULT_LOCALE, LOCALES } from "@restaurant-pos/configuration";
import { LOCALE_COOKIE } from "@restaurant-pos/shared";
import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  localeDetection: true,
  localeCookie: {
    name: LOCALE_COOKIE,
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  },
});
