import type { Locale } from "@restaurant-pos/configuration";
import { translate } from "@/lib/i18n";
import type {
  AppNotification,
  NotificationParam,
  NotificationTextPart,
} from "@/stores/notifications";

type ResolvedParams = Record<string, string | number>;

function resolveParam(value: NotificationParam, locale: Locale, depth: number): string | number {
  if (typeof value !== "object" || value === null || typeof value.key !== "string" || depth > 3) {
    return typeof value === "object" || value === null ? "" : value;
  }
  return translate(locale, value.key, resolveParams(value.params, locale, depth + 1));
}

function resolveParams(
  params: Record<string, NotificationParam> | undefined,
  locale: Locale,
  depth: number,
): ResolvedParams | undefined {
  if (!params) return undefined;
  return Object.fromEntries(
    Object.entries(params).map(([key, value]) => [key, resolveParam(value, locale, depth)]),
  );
}

function resolveText(
  key: string | undefined,
  params: Record<string, NotificationParam> | undefined,
  legacyText: string | undefined,
  locale: Locale,
): string | undefined {
  if (key) return translate(locale, key, resolveParams(params, locale, 0));
  return legacyText;
}

function resolvePart(part: NotificationTextPart, locale: Locale): string | undefined {
  return "text" in part ? part.text : translate(locale, part.key, resolveParams(part.params, locale, 0));
}

/** Resolve a persisted notification in the locale active at render time. */
export function resolveNotificationTitle(
  item: Pick<AppNotification, "titleKey" | "titleParams" | "title">,
  locale: Locale,
): string | undefined {
  return resolveText(item.titleKey, item.titleParams, item.title, locale);
}

export function resolveNotificationBody(
  item: Pick<AppNotification, "bodyKey" | "bodyParams" | "bodySegments" | "body">,
  locale: Locale,
): string | undefined {
  if (item.bodySegments?.length) {
    const parts = item.bodySegments
      .map((part) => resolvePart(part, locale))
      .filter((part): part is string => Boolean(part));
    if (parts.length > 0) return parts.join(" · ");
  }
  return resolveText(item.bodyKey, item.bodyParams, item.body, locale);
}
