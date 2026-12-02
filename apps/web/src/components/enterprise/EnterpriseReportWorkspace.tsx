"use client";

import { useState } from "react";
import type { EnterpriseNavItem } from "@restaurant-pos/shared";
import { useQuery } from "@tanstack/react-query";
import {
  Badge,
  Button,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableContent,
  TableHeader,
  TableRow,
} from "@restaurant-pos/ui";
import { Download, Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import { EnterpriseFilters } from "@/components/enterprise/EnterpriseFilters";
import { EnterprisePageShell } from "@/components/enterprise/EnterprisePageShell";
import { usePermissions } from "@/hooks/usePermissions";
import api from "@/lib/api";
import {
  displayValue,
  downloadCsv,
  enterpriseReportPath,
  humanizeColumn,
  isSafeKey,
  normalizeReportResponse,
  requestParams,
  toCsv,
  visibleColumns,
  EMPTY_ENTERPRISE_FILTERS,
  type EnterpriseFilterValues,
} from "@/lib/enterprise/contract";
import { translatedLabel, type EnterpriseTranslator } from "@/lib/enterprise/i18n";

interface EnterpriseReportWorkspaceProps {
  descriptor: EnterpriseNavItem;
}

export function EnterpriseReportWorkspace({ descriptor }: EnterpriseReportWorkspaceProps) {
  const common = useTranslations("enterprise.common") as EnterpriseTranslator;
  const reports = useTranslations("reports") as EnterpriseTranslator;
  const { can } = usePermissions();
  const [filters, setFilters] = useState<EnterpriseFilterValues>(EMPTY_ENTERPRISE_FILTERS);
  const canView = can(descriptor.permission);

  const reportQuery = useQuery({
    queryKey: ["enterprise", "reports", descriptor.key, filters],
    queryFn: async () => {
      const response = await api.get<unknown>(enterpriseReportPath(descriptor.key), {
        params: requestParams(filters, { pagination: false }),
      });
      return normalizeReportResponse(response.data, descriptor.key);
    },
    enabled: canView,
  });

  const report = reportQuery.data;
  const rows = report?.rows ?? [];
  const descriptorColumns = visibleColumns(descriptor);
  const rowKeys = [...new Set(rows.flatMap((row) => Object.keys(row)))].filter(isSafeKey);
  const matchedColumns = descriptorColumns.filter((column) => rows.some((row) => column in row));
  const columns = matchedColumns.length ? matchedColumns : rowKeys;
  const period = report?.period;

  return (
    <EnterprisePageShell
      descriptor={descriptor}
      canView={canView}
      loading={reportQuery.isLoading}
      error={reportQuery.isError}
      empty={!reportQuery.isLoading && !reportQuery.isError && rows.length === 0}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            data-testid="enterprise-report-export"
            disabled={!rows.length}
            onClick={() => downloadCsv(toCsv(rows, columns), `${descriptor.key}-report.csv`)}
            className="w-full sm:w-auto"
          >
            <Download size={15} aria-hidden /> {common("exportCsv")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            data-testid="enterprise-report-print"
            disabled={!rows.length}
            onClick={() => {
              if (typeof window !== "undefined") window.print();
            }}
            className="w-full sm:w-auto"
          >
            <Printer size={15} aria-hidden /> {common("print")}
          </Button>
        </div>
      }
    >
      {canView ? (
        <section className="space-y-4 sm:space-y-5" data-testid="enterprise-report-panel">
          <div className="rounded-[var(--radius-lg)] border border-line bg-card p-3 sm:p-4 md:p-5">
            <EnterpriseFilters descriptor={descriptor} value={filters} onChange={setFilters} />
          </div>

          {report ? (
            <div
              className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2 text-xs text-muted"
              data-testid="enterprise-report-context"
            >
              <Badge tone="info" data-testid="enterprise-report-key" className="w-fit">
                {report.reportKey}
              </Badge>
              <span
                className="inline-flex items-center rounded-full border border-line bg-surface px-2.5 py-1"
                data-testid="enterprise-report-period"
              >
                {reports("fields.from")}: {displayValue(period)}
              </span>
              <span
                className="inline-flex items-center rounded-full border border-line bg-surface px-2.5 py-1"
                data-testid="enterprise-report-branch"
              >
                {reports("fields.branch")}: {report.branchId ?? translatedLabel(common, "allBranches", "All branches")}
              </span>
            </div>
          ) : null}

          {report?.summary.length ? (
            <div
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
              data-testid="enterprise-report-summary"
            >
              {report.summary.map((card, index) => (
                <article
                  key={`${card.label}-${index}`}
                  className="rounded-[var(--radius-lg)] border border-line bg-card p-4 sm:p-5"
                  data-testid={`enterprise-report-summary-${index}`}
                >
                  <p className="text-sm font-medium text-muted">{card.label}</p>
                  <p className="mt-2 text-xl font-semibold tracking-tight text-foreground tabular-nums sm:mt-3 sm:text-2xl">
                    {card.value}
                  </p>
                </article>
              ))}
            </div>
          ) : null}

          {!reportQuery.isLoading && !reportQuery.isError && rows.length ? (
            <div className="overflow-hidden rounded-[var(--radius-lg)] border border-line bg-card">
              <div className="overflow-x-auto -mx-px">
                <Table data-testid="enterprise-report-table" className="min-w-full">
                  <TableContent>
                    <TableHeader className="sticky top-0 z-10 bg-card">
                      <TableRow>
                        {columns.map((column) => (
                          <TableColumn key={column} className="whitespace-nowrap">
                            {humanizeColumn(column)}
                          </TableColumn>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((row, index) => (
                        <TableRow key={String(row.id ?? index)} data-testid={`enterprise-report-row-${index}`}>
                          {columns.map((column) => (
                            <TableCell key={column} className="max-w-xs truncate text-sm text-foreground">
                              {displayValue(row[column])}
                            </TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </TableContent>
                </Table>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}
    </EnterprisePageShell>
  );
}
