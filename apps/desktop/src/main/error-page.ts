import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { MESSAGES, resolveLocale, type Locale } from "@restaurant-pos/shared";
import { APP_NAME, BRAND_COLORS } from "./brand";

export type ErrorPageLocale = Locale;

export function resolveErrorPageLocale(value: string | undefined): ErrorPageLocale {
  return resolveLocale(value);
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Builds the offline shell error page from the structured locale catalogs. */
export function buildErrorHtml(locale: ErrorPageLocale, devUrl: string): string {
  const messages = MESSAGES[locale];
  const title = escapeHtml(messages.desktop.error.title);
  const message = escapeHtml(messages.desktop.error.message.replace("{url}", devUrl));
  const hint = escapeHtml(messages.desktop.error.hint);
  const product = escapeHtml(APP_NAME);

  return `<!doctype html>
<html lang="${escapeHtml(locale)}">
  <head>
    <meta charset="utf-8" />
    <title>${product}</title>
    <style>
      body { font-family: system-ui, sans-serif; background: ${BRAND_COLORS.iconBackground}; color: #f9fafb; display: grid; place-items: center; height: 100vh; margin: 0; }
      main { max-width: 640px; padding: 32px; border: 1px solid #2a5761; border-top: 4px solid ${BRAND_COLORS.accent}; border-radius: 12px; }
      code { display: block; margin-top: 16px; color: #7dd3d9; white-space: pre-wrap; }
    </style>
  </head>
  <body>
    <main>
      <p aria-label="${product}">${product}</p>
      <h1>${title}</h1>
      <p>${message}</p>
      <code aria-label="${hint}">${escapeHtml(devUrl)}</code>
    </main>
  </body>
</html>
`;
}

/** Writes a localized error page into a writable directory and returns its path. */
export function writeErrorPage(directory: string, locale: ErrorPageLocale, devUrl: string): string {
  mkdirSync(directory, { recursive: true });
  const filePath = path.join(directory, `error-${locale}.html`);
  writeFileSync(filePath, buildErrorHtml(locale, devUrl), "utf8");
  return filePath;
}
