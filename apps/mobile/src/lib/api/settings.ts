/**
 * Pure helpers for the new Settings screen.
 *
 * Settings does not introduce its own backend: server connection details reuse
 * the pairing feature, appearance/language reuse the shared vocabulary, and the
 * desktop printer bridge is an honest placeholder (no new dependency).
 */

import { APPEARANCE_MODES, LOCALES, type AppearanceMode, type Locale } from "@restaurant-pos/configuration";
import { LOCALE_DISPLAY_NAMES } from "@/lib/i18n";
import { normalizeLanUrl } from "./url";

export interface Option<T extends string> {
  value: T;
  label: string;
}

export const APPEARANCE_OPTIONS: readonly Option<AppearanceMode>[] = APPEARANCE_MODES.map((value) => ({
  value,
  label: value === "light" ? "Light" : value === "dark" ? "Dark" : "System",
}));

export const LANGUAGE_OPTIONS: readonly Option<Locale>[] = LOCALES.map((value) => ({
  value,
  label: LOCALE_DISPLAY_NAMES[value],
}));

/** There is no mobile print transport in this build; desktop owns printing. */
export const DESKTOP_PRINTER = {
  title: "Print via desktop",
  status: "Handled by the desktop app",
  description: "Receipts and kitchen slips are printed by the desktop terminal on this network. Printing from the phone is not available in this build.",
} as const;

/** Display only: the pairing token is never shown or logged. */
export function serverHostLabel(serverUrl: string | null | undefined): string {
  const value = serverUrl?.trim();
  if (!value) return "Not connected";
  try {
    const parsed = new URL(value);
    return `${parsed.hostname}${parsed.port ? `:${parsed.port}` : ""}`;
  } catch {
    return value;
  }
}

export function normalizeServerAddress(address: string): string {
  return normalizeLanUrl(address);
}
