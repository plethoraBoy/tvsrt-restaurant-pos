import type { ReportFilterState } from "./types";

const DAY_MS = 86400000;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function toDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function defaultReportRange(days = 7): Pick<ReportFilterState, "from" | "to"> {
  const to = new Date();
  const from = new Date(to.getTime() - Math.max(0, days - 1) * DAY_MS);
  return { from: toDateOnly(from), to: toDateOnly(to) };
}

function dateOnlyToUtc(value: string): number | null {
  const match = DATE_PATTERN.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const timestamp = Date.UTC(year, month - 1, day);
  const check = new Date(timestamp);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    return null;
  }
  return timestamp;
}

/** Returns the immediately preceding range of the same inclusive length. */
export function previousReportRange(from: string, to: string): Pick<ReportFilterState, "from" | "to"> {
  const start = dateOnlyToUtc(from);
  const end = dateOnlyToUtc(to);
  if (start === null || end === null || start > end) return { from, to };
  const days = Math.floor((end - start) / DAY_MS) + 1;
  return {
    from: toDateOnly(new Date(start - days * DAY_MS)),
    to: toDateOnly(new Date(start - DAY_MS)),
  };
}

/** Builds query parameters without empty filter values, safe for axios params. */
export function buildReportQuery(
  filters: ReportFilterState,
  extra: Record<string, string | number | undefined> = {}
): Record<string, string> {
  const merged: Record<string, string | number | undefined> = {
    from: filters.from || undefined,
    to: filters.to || undefined,
    branchId: filters.branchId || undefined,
    categoryId: filters.categoryId || undefined,
    ...extra,
  };
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(merged)) {
    if (value !== undefined && value !== "") result[key] = String(value);
  }
  return result;
}
