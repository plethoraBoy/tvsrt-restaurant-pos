"use client";

import type { ReactNode } from "react";
import type { DataTableColumn, DataTableFilter } from "@restaurant-pos/ui";
import { useTranslations } from "next-intl";
import { LocalizedDataTable } from "@/components/common/LocalizedDataTable";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";

interface RecordTableProps<T> {
  rows: readonly T[];
  columns: readonly DataTableColumn<T>[];
  getRowId: (row: T) => string;
  ariaLabel: string;
  isLoading: boolean;
  isError: boolean;
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  filters?: readonly DataTableFilter<T>[];
  toolbar?: ReactNode;
  emptyLabel?: string;
}

/**
 * Thin shared wrapper over the app's one DataTable. It centralises loading,
 * error and empty handling so every automation/integration subsection behaves
 * identically without introducing a second table implementation.
 */
export function RecordTable<T>({
  rows,
  columns,
  getRowId,
  ariaLabel,
  isLoading,
  isError,
  search,
  onSearchChange,
  searchPlaceholder,
  filters,
  toolbar,
  emptyLabel,
}: RecordTableProps<T>) {
  const common = useTranslations("common");
  const reports = useTranslations("reports");
  const empty = emptyLabel ?? common("states.empty");

  if (isLoading) return <LoadingState label={common("states.loading")} />;
  if (isError) return <ErrorState label={common("states.error")} />;
  if (!rows.length) return <EmptyState label={empty} />;

  return (
    <LocalizedDataTable<T>
      data={rows}
      columns={columns}
      getRowId={getRowId}
      ariaLabel={ariaLabel}
      search={{
        value: search,
        onChange: onSearchChange,
        placeholder: searchPlaceholder ?? common("actions.search"),
      }}
      filters={filters}
      toolbar={toolbar}
      emptyLabel={empty}
      labels={{
        search: common("actions.search"),
        searchPlaceholder: searchPlaceholder ?? common("actions.search"),
        all: common("actions.select"),
        rowsPerPage: reports("fields.pageSize"),
        showing: (from, to, total) => `${from}–${to} / ${total}`,
        previousPage: common("actions.back"),
        nextPage: common("actions.next"),
      }}
    />
  );
}

export default RecordTable;
