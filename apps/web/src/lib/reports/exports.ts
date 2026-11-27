import { buildReportQuery } from "./filters";
import type { ReportFilterState } from "./types";

export const REPORT_EXPORT_TYPES = ["sales", "inventory", "staff", "summary"] as const;
export type ReportExportType = (typeof REPORT_EXPORT_TYPES)[number];

export function isReportExportType(value: string): value is ReportExportType {
  return REPORT_EXPORT_TYPES.some((type) => type === value);
}

export const REPORT_EXPORT_FORMATS = ["csv", "xlsx", "pdf"] as const;
export type ReportExportFormat = (typeof REPORT_EXPORT_FORMATS)[number];

export type ReportI18nKey = `reports.${string}`;

export const REPORT_EXPORT_TYPE_LABEL_KEYS: Record<ReportExportType, ReportI18nKey> = {
  sales: "reports.types.dailySales",
  inventory: "reports.types.inventory",
  staff: "reports.types.staff",
  summary: "reports.types.allSummaries",
};

export const REPORT_EXPORT_FORMAT_LABEL_KEYS: Record<ReportExportFormat, ReportI18nKey> = {
  csv: "reports.actions.exportCsv",
  xlsx: "reports.formats.xlsx",
  pdf: "reports.formats.pdf",
};

export interface ReportExportRequest {
  path: string;
  filename: string;
  params: Record<string, string>;
}

export function reportExportFilename(type: ReportExportType, format: ReportExportFormat): string {
  return `${type}-report.${format}`;
}

export function buildReportExportRequest(
  type: ReportExportType,
  format: ReportExportFormat,
  filters: ReportFilterState,
  extra: Record<string, string | number | undefined> = {}
): ReportExportRequest {
  return {
    path: `/reports/${type}/export`,
    filename: reportExportFilename(type, format),
    params: buildReportQuery(filters, { ...extra, format }),
  };
}
