import { translate, type Locale } from "@restaurant-pos/shared";

/**
 * Theme-builder copy lives in the shared EN/TA catalogs under
 * `themeBuilder.labels` and `themeBuilder.options`, so there is one
 * translation source for every client. Unknown keys keep the old fallback.
 */
export function builderLabel(locale: string, key: string): string {
  const path = `themeBuilder.labels.${key}`;
  const label = translate(locale as Locale, path);
  return label === path ? key : label;
}

export function builderOptionLabel(locale: string, value: string): string {
  const key = value.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
  if (!key) return value;
  const path = `themeBuilder.options.${key}`;
  const label = translate(locale as Locale, path);
  return label === path ? value : label;
}

export const PALETTE_SWATCHES = [
  "#4f46e5", "#2563eb", "#0284c7", "#059669", "#16a34a", "#d97706", "#dc2626", "#7c3aed",
  "#0f172a", "#334155", "#64748b", "#94a3b8", "#e2e8f0", "#f8fafc", "#ffffff", "#111827",
];
