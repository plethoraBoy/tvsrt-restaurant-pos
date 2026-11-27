/** Translator shape shared by next-intl and the lightweight test doubles. */
export type EnterpriseTranslator = ((key: string) => string) & {
  has?: (key: string) => boolean;
};

/**
 * Resolve an enterprise locale key without emitting a missing-message error.
 *
 * Agent 04 owns the message catalog. When a key has not landed yet, callers
 * provide an explicit safe fallback instead of asking next-intl to render a
 * missing message (which throws `IntlError: MISSING_MESSAGE`).
 */
export function translatedLabel(
  t: EnterpriseTranslator,
  key: string,
  fallback: string,
): string {
  try {
    if (typeof t.has === "function" && t.has(key)) return t(key);
  } catch {
    // Missing provider in a unit test: fall through to the catalog label.
  }
  return fallback;
}
