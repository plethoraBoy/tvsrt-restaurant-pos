"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { EnterpriseNavItem } from "@restaurant-pos/shared";
import { Button, Field, Input, Select } from "@restaurant-pos/ui";
import { useTranslations } from "next-intl";
import {
  EMPTY_ENTERPRISE_FILTERS,
  humanizeColumn,
  type EnterpriseFilterValues,
} from "@/lib/enterprise/contract";
import { translatedLabel, type EnterpriseTranslator } from "@/lib/enterprise/i18n";

interface EnterpriseFiltersProps {
  descriptor: EnterpriseNavItem;
  value: EnterpriseFilterValues;
  onChange: (next: EnterpriseFilterValues) => void;
  disabled?: boolean;
}

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100].map((size) => ({ id: String(size), label: String(size) }));

/** Filter bar built only from fields the descriptor actually cares about. */
export function EnterpriseFilters({ descriptor, value, onChange, disabled = false }: EnterpriseFiltersProps) {
  const common = useTranslations("enterprise.common") as EnterpriseTranslator;
  const reports = useTranslations("reports") as EnterpriseTranslator;
  const [searchDraft, setSearchDraft] = useState(value.search);

  // Search is debounced; every other control is applied immediately.
  useEffect(() => {
    if (searchDraft === value.search) return;
    const timer = setTimeout(() => onChange({ ...value, search: searchDraft, page: 1 }), 300);
    return () => clearTimeout(timer);
  }, [searchDraft, value, onChange]);

  const fields = descriptor.fields;
  const showBranch = fields.some(
    (field) => field.source === "branches" || /(^|from|to)branchId$/i.test(field.name),
  );
  const statusField = fields.find((field) => field.name === "status");
  const showDates =
    Boolean(descriptor.supportsDateRange) ||
    fields.some((field) => field.type === "date" || field.type === "datetime");
  const showPagination = descriptor.surface === "resource";

  const update = <K extends keyof EnterpriseFilterValues>(key: K, next: EnterpriseFilterValues[K]) => {
    onChange({ ...value, [key]: next, ...(key === "page" ? {} : { page: 1 }) });
  };

  const apply = (event?: FormEvent) => {
    event?.preventDefault();
    onChange({ ...value, search: searchDraft, page: 1 });
  };

  const reset = () => {
    setSearchDraft(EMPTY_ENTERPRISE_FILTERS.search);
    onChange(EMPTY_ENTERPRISE_FILTERS);
  };

  return (
    <form
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      data-testid="enterprise-filters"
      onSubmit={apply}
    >
      <Field label={common("search")} htmlFor="enterprise-filter-search">
        <Input
          id="enterprise-filter-search"
          data-testid="enterprise-filter-search"
          value={searchDraft}
          disabled={disabled}
          placeholder={common("search")}
          onChange={(event) => setSearchDraft(event.target.value)}
        />
      </Field>

      {showBranch ? (
        <Field label={common("branch")} htmlFor="enterprise-filter-branch">
          <Input
            id="enterprise-filter-branch"
            data-testid="enterprise-filter-branch"
            value={value.branchId}
            disabled={disabled}
            placeholder={translatedLabel(common, "allBranches", "All branches")}
            onChange={(event) => update("branchId", event.target.value)}
          />
        </Field>
      ) : null}

      {statusField ? (
        <Field label={humanizeColumn(statusField.name)} htmlFor="enterprise-filter-status">
          <Select
            id="enterprise-filter-status"
            data-testid="enterprise-filter-status"
            value={value.status}
            disabled={disabled}
            placeholder={translatedLabel(common, "all", "All")}
            options={(statusField.options ?? []).map((option) => ({ id: option, label: option }))}
            onChange={(next) => update("status", next)}
          />
        </Field>
      ) : null}

      {showDates ? (
        <>
          <Field label={reports("fields.from")} htmlFor="enterprise-filter-from">
            <Input
              id="enterprise-filter-from"
              data-testid="enterprise-filter-from"
              type="date"
              value={value.from}
              disabled={disabled}
              onChange={(event) => update("from", event.target.value)}
            />
          </Field>
          <Field label={reports("fields.to")} htmlFor="enterprise-filter-to">
            <Input
              id="enterprise-filter-to"
              data-testid="enterprise-filter-to"
              type="date"
              value={value.to}
              disabled={disabled}
              onChange={(event) => update("to", event.target.value)}
            />
          </Field>
        </>
      ) : null}

      {showPagination ? (
        <>
          <Field label={common("page")} htmlFor="enterprise-filter-page">
            <Input
              id="enterprise-filter-page"
              data-testid="enterprise-filter-page"
              type="number"
              min={1}
              value={value.page}
              disabled={disabled}
              onChange={(event) => update("page", Math.max(1, Number(event.target.value) || 1))}
            />
          </Field>
          <Field label={reports("fields.pageSize")} htmlFor="enterprise-filter-page-size">
            <Select
              id="enterprise-filter-page-size"
              data-testid="enterprise-filter-page-size"
              value={String(value.pageSize)}
              disabled={disabled}
              options={PAGE_SIZE_OPTIONS}
              onChange={(next) => update("pageSize", Number(next) || EMPTY_ENTERPRISE_FILTERS.pageSize)}
            />
          </Field>
        </>
      ) : null}

      <div className="flex flex-col justify-end gap-2 sm:flex-row sm:items-end">
        <Button type="submit" variant="outline" data-testid="enterprise-filter-apply" disabled={disabled}>
          {common("filter")}
        </Button>
        <Button type="button" variant="ghost" data-testid="enterprise-filter-reset" onClick={reset} disabled={disabled}>
          {common("reset")}
        </Button>
      </div>
    </form>
  );
}
