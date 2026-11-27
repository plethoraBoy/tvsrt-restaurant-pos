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
        <>
          <Button
            type="button"
            size="sm"
            variant="outline"
            data-testid="enterprise-report-export"
            disabled={!rows.length}
            onClick={() => downloadCsv(toCsv(rows, columns), `${descriptor.key}-report.csv`)}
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
          >
            <Printer size={15} aria-hidden /> {common("print")}
          </Button>
        </>
      }
    >
      {canView ? (
        <section className="space-y-4" data-testid="enterprise-report-panel">
          <EnterpriseFilters descriptor={descriptor} value={filters} onChange={setFilters} />

          {report ? (
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted" data-testid="enterprise-report-context">
              <Badge tone="info" data-testid="enterprise-report-key">
                {report.reportKey}
              </Badge>
              <span data-testid="enterprise-report-period">
                {reports("fields.from")}: {displayValue(period)}
              </span>
              <span data-testid="enterprise-report-branch">
                {reports("fields.branch")}:{' '}
                {report.branchId ?? translatedLabel(common, "allBranches", "All branches")}
              </span>
            </div>
          ) : null}

          {report?.summary.length ? (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4" data-testid="enterprise-report-summary">
              {report.summary.map((card, index) => (
                <div key={`${card.label}-${index}`} className="card min-w-0 p-4" data-testid={`enterprise-report-summary-${index}`}>
                  <p className="eyebrow truncate">{card.label}</p>
                  <p className="mt-2 truncate text-xl font-semibold tabular-nums text-foreground">{card.value}</p>
                </div>
              ))}
            </div>
          ) : null}

          {!reportQuery.isLoading && !reportQuery.isError && rows.length ? (
            <Table data-testid="enterprise-report-table">
              <TableContent>
                <TableHeader>
                  <TableRow>
                    {columns.map((column) => (
                      <TableColumn key={column}>{humanizeColumn(column)}</TableColumn>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row, index) => (
                    <TableRow key={String(row.id ?? index)} data-testid={`enterprise-report-row-${index}`}>
                      {columns.map((column) => (
                        <TableCell key={column} className="max-w-xs truncate">
                          {displayValue(row[column])}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </TableContent>
            </Table>
          ) : null}
        </section>
      ) : null}
    </EnterprisePageShell>
  );
}
