"use client";

import type { EnterpriseNavItem } from "@restaurant-pos/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
  type BadgeTone,
} from "@restaurant-pos/ui";
import { RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { EnterprisePageShell } from "@/components/enterprise/EnterprisePageShell";
import { usePermissions } from "@/hooks/usePermissions";
import api from "@/lib/api";
import {
  displayValue,
  enterpriseSystemPath,
  humanizeColumn,
  isSafeKey,
  normalizeSystemResponse,
  type EnterpriseSystemSection,
} from "@/lib/enterprise/contract";
import { translatedLabel, type EnterpriseTranslator } from "@/lib/enterprise/i18n";

interface EnterpriseSystemWorkspaceProps {
  descriptor: EnterpriseNavItem;
}

function statusTone(status: string | null): BadgeTone {
  if (!status) return "neutral";
  const value = status.toUpperCase();
  if (["UP", "OK", "HEALTHY", "ACTIVE", "READY"].includes(value)) return "success";
  if (["DOWN", "ERROR", "FAILED", "UNHEALTHY", "CRITICAL"].includes(value)) return "danger";
  if (["WARN", "WARNING", "DEGRADED", "PENDING"].includes(value)) return "warning";
  return "info";
}

function SystemRows({ section, index }: { section: EnterpriseSystemSection; index: number }) {
  const columns = [...new Set(section.rows.flatMap((row) => Object.keys(row)))].filter(isSafeKey);
  if (section.rows.length && columns.length) {
    return (
      <div className="overflow-x-auto">
        <Table data-testid={`enterprise-system-table-${index}`}>
          <TableContent>
            <TableHeader>
              <TableRow>
                {columns.map((column) => (
                  <TableColumn key={column} className="whitespace-nowrap">
                    {humanizeColumn(column)}
                  </TableColumn>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {section.rows.map((row, rowIndex) => (
                <TableRow key={String(row.id ?? rowIndex)} data-testid={`enterprise-system-row-${index}-${rowIndex}`}>
                  {columns.map((column) => (
                    <TableCell key={column} className="max-w-[20rem] truncate" title={displayValue(row[column])}>
                      {displayValue(row[column])}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </TableContent>
        </Table>
      </div>
    );
  }

  if (!section.values.length) return null;
  return (
    <div className="overflow-x-auto" data-testid={`enterprise-system-values-${index}`}>
      <Table>
        <TableContent>
          <TableHeader>
            <TableRow>
              <TableColumn className="w-[min(22rem,40%)]">Field</TableColumn>
              <TableColumn>Value</TableColumn>
            </TableRow>
          </TableHeader>
          <TableBody>
            {section.values.map((entry) => (
              <TableRow key={entry.label}>
                <TableCell className="whitespace-nowrap font-medium text-foreground">{entry.label}</TableCell>
                <TableCell className="break-words text-muted">{displayValue(entry.value)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </TableContent>
      </Table>
    </div>
  );
}

export function EnterpriseSystemWorkspace({ descriptor }: EnterpriseSystemWorkspaceProps) {
  const common = useTranslations("enterprise.common") as EnterpriseTranslator;
  const { can } = usePermissions();
  const queryClient = useQueryClient();
  const canView = can(descriptor.permission);

  const systemQuery = useQuery({
    queryKey: ["enterprise", "system", descriptor.key],
    queryFn: async () => {
      const response = await api.get<unknown>(enterpriseSystemPath(descriptor.key));
      return normalizeSystemResponse(response.data, descriptor.key);
    },
    enabled: canView,
  });

  const system = systemQuery.data;
  const sections = system?.sections ?? [];

  return (
    <EnterprisePageShell
      descriptor={descriptor}
      canView={canView}
      loading={systemQuery.isLoading}
      error={systemQuery.isError}
      empty={!systemQuery.isLoading && !systemQuery.isError && sections.length === 0}
      actions={
        <Button
          type="button"
          size="sm"
          variant="outline"
          data-testid="enterprise-system-refresh"
          disabled={systemQuery.isFetching}
          onClick={() => {
            void queryClient.invalidateQueries({ queryKey: ["enterprise", "system", descriptor.key] });
          }}
        >
          <RefreshCw size={15} aria-hidden /> {translatedLabel(common, "refresh", "Refresh")}
        </Button>
      }
    >
      {canView && system ? (
        <section className="space-y-4" data-testid="enterprise-system-panel">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted" data-testid="enterprise-system-meta">
            <Badge tone={statusTone(system.status)} data-testid="enterprise-system-status">
              {system.status ?? "—"}
            </Badge>
            {system.generatedAt ? (
              <time dateTime={system.generatedAt} data-testid="enterprise-system-generated-at">
                {system.generatedAt}
              </time>
            ) : null}
            <span data-testid="enterprise-system-key">{system.key}</span>
          </div>

          <div className="space-y-4" data-testid="enterprise-system-sections">
            {sections.map((section, index) => (
              <section
                key={`${section.key}-${index}`}
                className="panel min-w-0"
                data-testid={`enterprise-system-section-${index}`}
              >
                <div className="panel-header">
                  <h2 className="section-title truncate" data-testid={`enterprise-system-section-title-${index}`}>
                    {section.title}
                  </h2>
                  <span className="tabular-nums text-xs text-muted">
                    {section.rows.length > 0 ? section.rows.length : section.values.length}
                  </span>
                </div>
                <div className="panel-body">
                  <SystemRows section={section} index={index} />
                </div>
              </section>
            ))}
          </div>
        </section>
      ) : null}
    </EnterprisePageShell>
  );
}
