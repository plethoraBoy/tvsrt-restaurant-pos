"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import {
  AlertTriangle,
  Archive,
  Check,
  Download,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  Badge,
  Button,
  Field,
  Input,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  type DataTableColumn,
} from "@restaurant-pos/ui";
import { LocalizedDataTable as DataTable } from "@/components/common/LocalizedDataTable";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/common/PageStates";
import {
  DeckEmpty,
  DeckHead,
  DeckMetric,
  DeckPanel,
  DeckStatus,
  DeckTimeline,
} from "@/components/deck";
import api from "@/lib/api";
import { useDateTime } from "@/lib/format";
import { usePermissions } from "@/hooks/usePermissions";
import {
  AUDIT_MODULES,
  auditActionKind,
  auditDetailsText,
  auditStatusForEntry,
  auditUserLabel,
  downloadAuditCsv,
  emptyAuditFilters,
  filterAuditEntries,
  moduleForAuditEntry,
  parseAuditJson,
  summarizeAuditEntries,
  type AuditFilterState,
  type AuditModuleId,
} from "@/lib/audit";
import type { AuditLogRecord } from "@/components/business/types";

type AuditRow = AuditLogRecord & {
  before?: string | null;
  after?: string | null;
  userAgent?: string | null;
};

const summaryCards = [
  { id: "total", label: "Total activities", icon: Archive, tone: "neutral" as const },
  { id: "create", label: "Created", icon: Plus, tone: "success" as const },
  { id: "update", label: "Updated", icon: Pencil, tone: "info" as const },
  { id: "delete", label: "Deleted", icon: Trash2, tone: "warning" as const },
  { id: "failed", label: "Failed", icon: AlertTriangle, tone: "danger" as const },
  { id: "security", label: "Recent security events", icon: ShieldCheck, tone: "warning" as const },
] as const;

function prettyValue(value: string | null | undefined): string {
  const parsed = parseAuditJson(value);
  if (parsed === null || parsed === undefined) return "—";
  return typeof parsed === "string" ? parsed : JSON.stringify(parsed, null, 2);
}

/** Resolve `?module=` once during state initialization so deep links work without an effect. */
function readInitialAuditFilters(): AuditFilterState {
  if (typeof window === "undefined") return emptyAuditFilters;
  const requested = new URLSearchParams(window.location.search).get("module");
  if (!requested || !AUDIT_MODULES.some((entry) => entry.id === requested)) return emptyAuditFilters;
  return { ...emptyAuditFilters, module: requested as AuditModuleId };
}

export default function AuditPage() {
  const t = useTranslations("business");
  const nav = useTranslations("nav");
  const common = useTranslations("common");
  const reports = useTranslations("reports");
  const dateTime = useDateTime();
  const { can } = usePermissions();
  const canView = can("audit.view");

  const [draft, setDraft] = useState<AuditFilterState>(readInitialAuditFilters);
  const [filters, setFilters] = useState<AuditFilterState>(readInitialAuditFilters);
  const [selected, setSelected] = useState<AuditRow | null>(null);
  const [page, setPage] = useState(1);

  const auditQuery = useQuery({
    queryKey: ["audit", "dashboard"],
    queryFn: async (): Promise<AuditRow[]> =>
      ((await api.get<AuditLogRecord[]>("/audit", { params: { take: 500 } })).data ?? []) as AuditRow[],
    enabled: canView,
  });

  // Rows are always real backend records. Server-side entity/id filters are
  // kept in the query key below so future backend filter support is picked up
  // without duplicating the client-side dashboard filters.
  const logs = useMemo(() => auditQuery.data ?? [], [auditQuery.data]);
  const summary = useMemo(() => summarizeAuditEntries(logs), [logs]);
  const visible = useMemo(() => filterAuditEntries(logs, filters), [logs, filters]);
  const pageCount = Math.max(1, Math.ceil(visible.length / filters.pageSize));
  const safePage = Math.min(page, pageCount);
  const pagedRows = useMemo(
    () => visible.slice((safePage - 1) * filters.pageSize, safePage * filters.pageSize),
    [visible, safePage, filters.pageSize],
  );
  const moduleLabel = (id: string) =>
    AUDIT_MODULES.find((entry) => entry.id === id)?.label ?? id;

  const syncModuleParam = (moduleId: AuditModuleId | "all") => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (moduleId === "all") url.searchParams.delete("module");
    else url.searchParams.set("module", moduleId);
    window.history.replaceState(window.history.state, "", url);
  };

  const apply = (next: Partial<AuditFilterState>) => {
    setFilters((current) => ({ ...current, ...next }));
    setDraft((current) => ({ ...current, ...next }));
    setPage(1);
    if (next.module) syncModuleParam(next.module);
  };

  const reset = () => {
    setFilters(emptyAuditFilters);
    setDraft(emptyAuditFilters);
    setPage(1);
    syncModuleParam("all");
  };

  const drillDown = (id: (typeof summaryCards)[number]["id"]) => {
    if (id === "total") {
      reset();
      return;
    }
    if (id === "security") {
      apply({ module: "security", status: "all" });
      return;
    }
    if (id === "failed") {
      apply({ status: "failed", module: "all" });
      return;
    }
    const next = {
      ...emptyAuditFilters,
      action: id,
      pageSize: draft.pageSize || emptyAuditFilters.pageSize,
    };
    setFilters(next);
    setDraft(next);
    setPage(1);
    syncModuleParam("all");
  };

  const timelineItems = visible.slice(0, 12).map((entry) => ({
    id: entry.id,
    time: dateTime(entry.createdAt),
    label: entry.action,
    detail: `${moduleLabel(moduleForAuditEntry(entry))} · ${entry.entity}`,
  }));
  const relatedItems = selected
    ? logs
        .filter((entry) => selected.entityId && entry.entityId === selected.entityId)
        .slice(0, 8)
        .map((entry) => ({
          id: entry.id,
          time: dateTime(entry.createdAt),
          label: entry.action,
          detail: `${moduleLabel(moduleForAuditEntry(entry))} · ${entry.entity}`,
        }))
    : [];

  if (!canView) {
    return (
      <div className="deck-wrap">
        <DeckHead eyebrow="Access" title={nav("audit")} description={t("audit.subtitle")} />
        <ErrorState label={common("states.error")} />
      </div>
    );
  }

  const columns: DataTableColumn<AuditRow>[] = [
    {
      id: "createdAt",
      header: t("common.createdAt"),
      cell: (entry) => <span className="whitespace-nowrap tabular-nums">{dateTime(entry.createdAt)}</span>,
      value: (entry) => entry.createdAt,
    },
    {
      id: "module",
      header: "Module",
      cell: (entry) => <Badge tone="info">{moduleLabel(moduleForAuditEntry(entry))}</Badge>,
      value: (entry) => moduleLabel(moduleForAuditEntry(entry)),
    },
    {
      id: "action",
      header: t("audit.action"),
      cell: (entry) => <span className="font-medium">{entry.action}</span>,
      value: (entry) => entry.action,
    },
    {
      id: "entity",
      header: t("audit.entity"),
      cell: (entry) => (
        <div className="min-w-0">
          <div className="truncate">{entry.entity}</div>
          {entry.entityId ? (
            <div className="truncate font-mono text-xs text-muted">{entry.entityId}</div>
          ) : null}
        </div>
      ),
      value: (entry) => `${entry.entity} ${entry.entityId ?? ""}`,
    },
    {
      id: "user",
      header: t("common.customer"),
      cell: (entry) => <span className="block truncate">{auditUserLabel(entry)}</span>,
      value: (entry) => auditUserLabel(entry),
    },
    {
      id: "status",
      header: t("common.status"),
      cell: (entry) => (
        <DeckStatus tone={auditStatusForEntry(entry) === "failed" ? "failed" : "completed"}>
          {auditStatusForEntry(entry) === "failed" ? "Failed" : "Success"}
        </DeckStatus>
      ),
      value: (entry) => auditStatusForEntry(entry),
    },
    {
      id: "details",
      header: t("audit.details"),
      cell: (entry) => <span className="line-clamp-1 text-xs text-muted">{auditDetailsText(entry)}</span>,
      value: (entry) => auditDetailsText(entry),
    },
    {
      id: "view",
      header: common("actions.viewAll"),
      align: "right",
      cell: (entry) => (
        <Button type="button" size="sm" variant="outline" onClick={() => setSelected(entry)}>
          {common("actions.viewAll")}
        </Button>
      ),
    },
  ];

  return (
    <div className="deck-wrap">
      <DeckHead
        eyebrow="Forensic console"
        title={nav("audit")}
        description={t("audit.subtitle")}
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => downloadAuditCsv(visible, "audit-log.csv")}
            disabled={!visible.length}
          >
            <Download size={15} aria-hidden /> {common("actions.export")} CSV
          </Button>
        }
      />

      <div className="deck-grid mb-3">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          const value = summary[card.id === "security" ? "security" : card.id];
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => drillDown(card.id)}
              className="deck-panel deck-span-4 p-3 text-left"
              data-audit-summary={card.id}
            >
              <div className="flex items-start justify-between gap-2">
                <DeckMetric
                  label={card.label}
                  value={value}
                  note={card.id === "total" ? "All records" : "Drill down"}
                />
                <Icon size={16} className="shrink-0 text-muted" aria-hidden />
              </div>
            </button>
          );
        })}
      </div>

      <DeckPanel
        eyebrow="Query"
        title={t("audit.title")}
        actions={<span className="text-xs text-muted tabular-nums">{visible.length} / {logs.length}</span>}
        className="mb-3"
      >
        <form
          className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4"
          onSubmit={(event) => {
            event.preventDefault();
            setFilters({ ...draft });
            setPage(1);
            syncModuleParam(draft.module);
          }}
        >
          <Field label="Module" htmlFor="audit-module">
            <select
              id="audit-module"
              className="control-input w-full min-w-0"
              value={draft.module}
              onChange={(event) =>
                setDraft({ ...draft, module: event.target.value as AuditModuleId | "all" })
              }
            >
              {AUDIT_MODULES.map((module) => (
                <option key={module.id} value={module.id}>
                  {module.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label={common("actions.search")} htmlFor="audit-search">
            <Input
              id="audit-search"
              value={draft.search}
              placeholder={common("actions.search")}
              onChange={(event) => setDraft({ ...draft, search: event.target.value })}
            />
          </Field>
          <Field label={t("audit.action")} htmlFor="audit-action">
            <Input
              id="audit-action"
              value={draft.action}
              placeholder={t("audit.action")}
              onChange={(event) => setDraft({ ...draft, action: event.target.value })}
            />
          </Field>
          <Field label={t("common.reference")} htmlFor="audit-record-id">
            <Input
              id="audit-record-id"
              value={draft.recordId}
              placeholder={t("common.reference")}
              onChange={(event) => setDraft({ ...draft, recordId: event.target.value })}
            />
          </Field>
          <Field label="User" htmlFor="audit-user">
            <Input
              id="audit-user"
              value={draft.user}
              placeholder="Name, email or ID"
              onChange={(event) => setDraft({ ...draft, user: event.target.value })}
            />
          </Field>
          <Field label={t("common.status")} htmlFor="audit-status">
            <select
              id="audit-status"
              className="control-input w-full min-w-0"
              value={draft.status}
              onChange={(event) =>
                setDraft({ ...draft, status: event.target.value as AuditFilterState["status"] })
              }
            >
              <option value="all">All</option>
              <option value="success">Success</option>
              <option value="failed">Failed</option>
            </select>
          </Field>
          <Field label={reports("fields.from")} htmlFor="audit-from">
            <Input
              id="audit-from"
              type="date"
              value={draft.from}
              onChange={(event) => setDraft({ ...draft, from: event.target.value })}
            />
          </Field>
          <Field label={reports("fields.to")} htmlFor="audit-to">
            <Input
              id="audit-to"
              type="date"
              value={draft.to}
              onChange={(event) => setDraft({ ...draft, to: event.target.value })}
            />
          </Field>
          {/* The two filter actions need a full row at sm/md: keeping them in
              one 4-column grid cell overflowed the row to the left at 768px. */}
          <div className="flex flex-col justify-end gap-2 sm:col-span-2 sm:flex-row xl:col-span-4">
            <Button type="submit" variant="outline" className="flex-1 sm:flex-none">
              <Search size={15} aria-hidden /> {common("actions.filter")}
            </Button>
            <Button type="button" variant="ghost" onClick={reset} className="flex-1 sm:flex-none">
              <RotateCcw size={15} aria-hidden /> Reset
            </Button>
          </div>
        </form>
      </DeckPanel>

      <div className="deck-grid">
        <DeckPanel eyebrow="Events" title={t("audit.title")} className="deck-span-8" flush>
          {auditQuery.isLoading ? <LoadingSkeleton label={common("states.loading")} /> : null}
          {auditQuery.isError ? <ErrorState label={common("states.error")} /> : null}
          {!auditQuery.isLoading && !auditQuery.isError ? (
            visible.length ? (
              <DataTable<AuditRow>
                key={`${filters.module}:${filters.search}:${filters.action}:${filters.recordId}:${filters.user}:${filters.status}:${filters.from}:${filters.to}:${filters.pageSize}`}
                data={pagedRows}
                columns={columns}
                getRowId={(entry) => entry.id}
                ariaLabel={nav("audit")}
                emptyLabel={common("states.empty")}
                search={false}
                pagination={{
                  page: safePage,
                  pageSize: filters.pageSize,
                  total: visible.length,
                  pageSizeOptions: [10, 25, 50],
                  onPageChange: setPage,
                  onPageSizeChange: (pageSize) => apply({ pageSize }),
                }}
                labels={{
                  all: common("actions.select"),
                  rowsPerPage: reports("fields.pageSize"),
                  showing: (from, to, total) => `${from}-${to} / ${total}`,
                  previousPage: common("actions.back"),
                  nextPage: common("actions.next"),
                }}
              />
            ) : (
              <div className="p-3">
                <EmptyState label={common("states.empty")} />
              </div>
            )
          ) : null}
        </DeckPanel>

        <DeckPanel eyebrow="Inspector" title="Event timeline" className="deck-span-4">
          {selected ? (
            <div className="mb-3 space-y-1 border-b border-line pb-3 text-xs">
              <div className="break-words font-medium">{selected.action}</div>
              <div className="text-muted">
                {moduleLabel(moduleForAuditEntry(selected))} · {dateTime(selected.createdAt)}
              </div>
              <DeckStatus tone={auditStatusForEntry(selected) === "failed" ? "failed" : "completed"}>
                {auditStatusForEntry(selected) === "failed" ? "Failed" : "Success"}
              </DeckStatus>
            </div>
          ) : null}
          <DeckTimeline items={timelineItems} />
          {!timelineItems.length ? <DeckEmpty title={common("states.empty")} /> : null}
        </DeckPanel>
      </div>

      <Sheet open={selected !== null} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        <SheetContent closeLabel={common("actions.close")} className="max-w-xl">
          <SheetHeader>
            <SheetTitle>{selected?.action ?? "Audit detail"}</SheetTitle>
            <SheetDescription>
              {selected ? moduleLabel(moduleForAuditEntry(selected)) : ""} ·{" "}
              {selected ? dateTime(selected.createdAt) : ""}
            </SheetDescription>
          </SheetHeader>
          {selected ? (
            <div className="space-y-4 text-sm">
              <dl className="grid grid-cols-1 gap-2 rounded-[var(--radius-md)] border border-line bg-surface p-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <dt className="eyebrow">Record ID</dt>
                  <dd className="break-all font-mono text-xs">{selected.entityId || selected.id}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="eyebrow">User</dt>
                  <dd className="break-words">{auditUserLabel(selected)}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="eyebrow">Status</dt>
                  <dd>{auditStatusForEntry(selected) === "failed" ? "Failed" : "Success"}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="eyebrow">Action kind</dt>
                  <dd>{auditActionKind(selected)}</dd>
                </div>
                {selected.ip ? (
                  <div className="min-w-0">
                    <dt className="eyebrow">IP</dt>
                    <dd className="break-all font-mono text-xs">{selected.ip}</dd>
                  </div>
                ) : null}
                {selected.userAgent ? (
                  <div className="min-w-0 sm:col-span-2">
                    <dt className="eyebrow">User agent</dt>
                    <dd className="break-words text-xs text-muted">{selected.userAgent}</dd>
                  </div>
                ) : null}
              </dl>
              <section className="space-y-2">
                <h3 className="section-title">{t("audit.details")}</h3>
                <pre className="max-h-48 overflow-auto rounded-[var(--radius-md)] border border-line bg-surface p-3 text-xs whitespace-pre-wrap break-words">
                  {auditDetailsText(selected)}
                </pre>
              </section>
              <section className="grid gap-3 lg:grid-cols-2">
                <div className="space-y-2">
                  <h3 className="section-title">Before</h3>
                  <pre className="max-h-64 overflow-auto rounded-[var(--radius-md)] border border-line bg-surface p-3 text-xs whitespace-pre-wrap break-words">
                    {prettyValue(selected.before)}
                  </pre>
                </div>
                <div className="space-y-2">
                  <h3 className="section-title">After</h3>
                  <pre className="max-h-64 overflow-auto rounded-[var(--radius-md)] border border-line bg-surface p-3 text-xs whitespace-pre-wrap break-words">
                    {prettyValue(selected.after)}
                  </pre>
                </div>
              </section>
              <section className="space-y-2">
                <h3 className="section-title">Related events</h3>
                <DeckTimeline items={relatedItems} />
              </section>
              <div className="flex justify-end">
                <Badge tone="info">
                  <Check size={12} aria-hidden /> {common("actions.close")}
                </Badge>
              </div>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}
