/** Business-entered names are data: only surface the Tamil variant in Tamil mode. */
export function localizedBusinessName(
  nameTa: unknown,
  fallback: unknown,
  locale: string,
): string {
  const tamil = typeof nameTa === "string" && nameTa.trim() ? nameTa : "";
  const base = typeof fallback === "string" && fallback.trim() ? fallback : "";
  return locale === "ta" && tamil ? tamil : base;
}
