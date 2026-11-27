import {
  LOCALE_COOKIE,
  LOCALE_STORAGE_KEY,
  MESSAGES,
  resolveLocale,
  type Locale,
} from "@restaurant-pos/shared";

/** Client components listen for this to switch language without a network request. */
export const LOCALE_CHANGE_EVENT = "pos:localechange";

type DesktopLocaleBridge = {
  posDesktop?: { locale?: { set(locale: Locale): Promise<unknown> } };
};

/** Keep Electron's native services in step with the renderer without a restart. */
export function syncDesktopLocale(locale: Locale): void {
  if (typeof window === "undefined") return;
  const bridge = (window as Window & DesktopLocaleBridge).posDesktop?.locale;
  void bridge?.set(locale).catch(() => undefined);
}

/**
 * Persist and apply a locale change without depending on a route request.
 * Updating the URL with the native History API also works while offline and
 * keeps deep links, query strings and anchors intact.
 */
export function applyWebLocale(value: string, options?: { updateUrl?: boolean }): Locale {
  const locale = resolveLocale(value);
  const updateUrl = options?.updateUrl ?? true;

  document.cookie = `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=31536000; SameSite=Lax`;
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Private browsing can disable storage; the cookie and URL still persist it.
  }

  document.documentElement.lang = locale;
  document.title = MESSAGES[locale].metadata.title;

  // Locale-aware router navigation owns the URL. Callers that need a bare
  // side-effect-only locale switch can opt out to avoid clobbering history.
  if (updateUrl) {
    const segments = (window.location.pathname || "/").split("/");
    if (segments[1] && ["en", "ta"].includes(segments[1])) {
      segments[1] = locale;
    } else {
      segments.splice(1, 0, locale);
    }
    const nextPath = `${segments.join("/") || "/"}${window.location.search}${window.location.hash}`;
    window.history.replaceState(null, "", nextPath);
  }

  window.dispatchEvent(new CustomEvent<Locale>(LOCALE_CHANGE_EVENT, { detail: locale }));
  syncDesktopLocale(locale);
  return locale;
}
