/**
 * CSV builder used by the report export contract test.
 *
 * Mirror of `src/nest/reports/csv.ts` in the backend repository. Kept here so
 * the web build and its tests do not need a checkout of the sibling backend.
 * Keep this file in sync with the backend source.
 */

export type CsvCell = string | number | boolean | null | undefined;

export const CSV_UTF8_BOM = "\uFEFF";

/** Escapes one CSV field using RFC 4180 quoting rules. */
export function escapeCsvCell(value: CsvCell): string {
  if (value === null || value === undefined) return "";
  const text = typeof value === "number" || typeof value === "boolean" ? String(value) : value;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Builds a CRLF-delimited CSV document without a BOM. */
export function buildCsv(rows: readonly (readonly CsvCell[])[]): string {
  return rows.map((row) => row.map(escapeCsvCell).join(",")).join("\r\n");
}

/** Builds a CSV document with a UTF-8 BOM so Excel reads Tamil text correctly. */
export function buildCsvWithBom(rows: readonly (readonly CsvCell[])[]): string {
  return `${CSV_UTF8_BOM}${buildCsv(rows)}`;
}
