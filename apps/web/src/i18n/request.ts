import { MESSAGES, POS_TIME_ZONE } from "@restaurant-pos/shared";
import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { notFound } from "next/navigation";
import { routing } from "./routing";

export default getRequestConfig(async ({ requestLocale }) => {
  const locale = await requestLocale;

  if (!locale || !hasLocale(routing.locales, locale)) {
    notFound();
  }

  return {
    locale,
    messages: MESSAGES[locale],
    timeZone: POS_TIME_ZONE,
  };
});
