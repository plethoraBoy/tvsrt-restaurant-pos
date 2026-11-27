import { describe, expect, it } from "vitest";
import {
  buildReportExportRequest,
  REPORT_EXPORT_FORMAT_LABEL_KEYS,
  REPORT_EXPORT_FORMATS,
  REPORT_EXPORT_TYPE_LABEL_KEYS,
  REPORT_EXPORT_TYPES,
  isReportExportType,
  reportExportFilename,
} from "../../src/lib/reports/exports";
import type { ReportFilterState } from "../../src/lib/reports/types";

const filters: ReportFilterState = {
  from: "2026-11-15",
  to: "2026-11-21",
  branchId: "branch-1",
  categoryId: "",
};

describe("report export helpers", () => {
  it("targets the dedicated export endpoint for every report type and format", () => {
    for (const type of REPORT_EXPORT_TYPES) {
      for (const format of REPORT_EXPORT_FORMATS) {
        const request = buildReportExportRequest(type, format, filters);
        expect(request.path).toBe(`/reports/${type}/export`);
        expect(request.filename).toBe(`${type}-report.${format}`);
        expect(request.params).toEqual({
          from: filters.from,
          to: filters.to,
          branchId: filters.branchId,
          format,
        });
      }
    }
  });

  it("preserves extra query values without exposing empty filters", () => {
    expect(buildReportExportRequest("inventory", "xlsx", filters, { pageSize: 50 })).toEqual({
      path: "/reports/inventory/export",
      filename: reportExportFilename("inventory", "xlsx"),
      params: {
        from: "2026-11-15",
        to: "2026-11-21",
        branchId: "branch-1",
        pageSize: "50",
        format: "xlsx",
      },
    });
  });

  it("narrows arbitrary select values to supported report types", () => {
    expect(isReportExportType("staff")).toBe(true);
    expect(isReportExportType("summary")).toBe(true);
    expect(isReportExportType("unknown")).toBe(false);
  });

  it("maps visible labels to structured report translation keys", () => {
    expect(REPORT_EXPORT_TYPE_LABEL_KEYS).toEqual({
      sales: "reports.types.dailySales",
      inventory: "reports.types.inventory",
      staff: "reports.types.staff",
      summary: "reports.types.allSummaries",
    });
    expect(REPORT_EXPORT_FORMAT_LABEL_KEYS.xlsx).toBe("reports.formats.xlsx");
    expect(REPORT_EXPORT_FORMAT_LABEL_KEYS.pdf).toBe("reports.formats.pdf");
    expect(REPORT_EXPORT_FORMAT_LABEL_KEYS.csv).toBe("reports.actions.exportCsv");
  });
});
