"use client";

import { translate, type Locale } from "@restaurant-pos/shared";
import { DataTable, type DataTableProps } from "@restaurant-pos/ui";
import { useLocale } from "next-intl";

/** The table component's pagination landmark label comes from the shared catalog. */
export function tablePaginationLabel(locale: string): string {
  return translate(locale as Locale, "common.table.pagination");
}

export function LocalizedDataTable<T>({ labels, ...props }: DataTableProps<T>) {
  const locale = useLocale();
  return (
    <DataTable
      {...props}
      labels={{
        sortAscending: translate(locale as Locale, "common.table.sortAscending"),
        sortDescending: translate(locale as Locale, "common.table.sortDescending"),
        ...labels,
        pagination: labels?.pagination ?? tablePaginationLabel(locale),
      }}
    />
  );
}
