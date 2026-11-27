/**
 * Pure helpers for the audit dashboard. Audit rows always come from the real
 * `/audit` backend endpoint; these functions only classify, filter and export
 * the records the API returned.
 */

export interface AuditEntryLike {
  id: string;
  action: string;
  entity: string;
  entityId?: string | null;
  userId?: string | null;
  user?: { id?: string; name?: string; email?: string } | null;
  details?: string | null;
  before?: string | null;
  after?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  createdAt: string;
}

export const AUDIT_MODULES = [
  { id: "all", label: "All modules" },
  { id: "products", label: "Products / Menu" },
  { id: "inventory", label: "Inventory" },
  { id: "orders", label: "Orders" },
  { id: "kot", label: "Kitchen / KOT" },
  { id: "billing", label: "Billing / Invoice" },
  { id: "payments", label: "Payment / Refund" },
  { id: "users", label: "Users & Permissions" },
  { id: "settings", label: "Settings" },
  { id: "security", label: "Security / Login" },
] as const;

export type AuditModuleId = (typeof AUDIT_MODULES)[number]["id"];
export type AuditActionKind = "create" | "update" | "delete" | "failed" | "other";
export type AuditStatus = "success" | "failed";

export interface AuditFilterState {
  module: AuditModuleId | "all";
  search: string;
  user: string;
  action: string;
  recordId: string;
  status: AuditStatus | "all";
  from: string;
  to: string;
  pageSize: number;
}

export const emptyAuditFilters: AuditFilterState = {
  module: "all",
  search: "",
  user: "",
  action: "",
  recordId: "",
  status: "all",
  from: "",
  to: "",
  pageSize: 25,
};

const modulePatterns: ReadonlyArray<{ id: Exclude<AuditModuleId, "all">; pattern: RegExp }> = [
  { id: "security", pattern: /^(auth|login|logout|session|password|security)|login|logout|sign[-_ ]?in|password/i },
  { id: "kot", pattern: /kot|ticket|kitchen|station/i },
  { id: "billing", pattern: /invoice|gst|tax[-_ ]?config/i },
  { id: "payments", pattern: /payment|refund|discount|pay/i },
  { id: "users", pattern: /user|staff|role|permission|employee|attendance|shift/i },
  { id: "products", pattern: /menu|product|item|category|recipe|addon|variant/i },
  { id: "inventory", pattern: /inventor|ingredient|supplier|stock|batch|purchase|waste|reorder/i },
  { id: "orders", pattern: /order|table|reservation/i },
  { id: "settings", pattern: /setting|branch|theme|configuration|config/i },
];

export function moduleForAuditEntry(entry: Pick<AuditEntryLike, "entity" | "action" | "details">): Exclude<AuditModuleId, "all"> {
  const haystack = `${entry.entity ?? ""} ${entry.action ?? ""} ${entry.details ?? ""}`;
  return modulePatterns.find(({ pattern }) => pattern.test(haystack))?.id ?? "settings";
}

export function auditStatusForEntry(entry: Pick<AuditEntryLike, "action" | "details">): AuditStatus {
  return /fail|denied|forbidden|unauthor|error|reject|invalid/i.test(
    `${entry.action ?? ""} ${entry.details ?? ""}`,
  )
    ? "failed"
    : "success";
}

export function auditActionKind(entry: Pick<AuditEntryLike, "action">): AuditActionKind {
  if (auditStatusForEntry(entry) === "failed") return "failed";
  const action = entry.action.toLowerCase();
  if (/create|add|issue|post|register/i.test(action)) return "create";
  if (/delete|remove|cancel|void|revoke/i.test(action)) return "delete";
  if (/update|edit|adjust|set|change|record|refund|merge|settle/i.test(action)) return "update";
  return "other";
}

/** Parses the JSON strings written by the backend audit service. */
export function parseAuditJson(value: string | null | undefined): unknown {
  if (!value) return null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
}

export function auditUserLabel(entry: Pick<AuditEntryLike, "user" | "userId">): string {
  return entry.user?.name ?? entry.user?.email ?? entry.userId ?? "—";
}

export function auditDetailsText(entry: Pick<AuditEntryLike, "details">): string {
  const details = parseAuditJson(entry.details);
  if (details === null || details === undefined) return "—";
  if (typeof details === "string") return details;
  if (Array.isArray(details)) return details.map((item) => String(item)).join(", ");
  if (typeof details === "object") {
    return Object.entries(details as Record<string, unknown>)
      .map(([key, value]) => `${key}: ${typeof value === "object" ? JSON.stringify(value) : String(value)}`)
      .join(" · ");
  }
  return String(details);
}

function startOfDay(date: string): number {
  return new Date(`${date}T00:00:00`).getTime();
}

function endOfDay(date: string): number {
  return new Date(`${date}T23:59:59.999`).getTime();
}

export function filterAuditEntries<T extends AuditEntryLike>(
  entries: readonly T[],
  filters: AuditFilterState,
): T[] {
  const query = filters.search.trim().toLocaleLowerCase();
  const action = filters.action.trim().toLocaleLowerCase();
  const user = filters.user.trim().toLocaleLowerCase();
  const recordId = filters.recordId.trim().toLocaleLowerCase();
  const from = filters.from ? startOfDay(filters.from) : Number.NEGATIVE_INFINITY;
  const to = filters.to ? endOfDay(filters.to) : Number.POSITIVE_INFINITY;

  return entries
    .filter((entry) => {
      if (filters.module !== "all" && moduleForAuditEntry(entry) !== filters.module) return false;
      if (filters.status !== "all" && auditStatusForEntry(entry) !== filters.status) return false;
      if (action && !entry.action.toLocaleLowerCase().includes(action)) return false;
      if (user && !auditUserLabel(entry).toLocaleLowerCase().includes(user)) return false;
      if (recordId && !(entry.entityId ?? "").toLocaleLowerCase().includes(recordId)) return false;
      const timestamp = new Date(entry.createdAt).getTime();
      if (Number.isFinite(timestamp) && (timestamp < from || timestamp > to)) return false;
      if (query) {
        const haystack = [
          entry.action,
          entry.entity,
          entry.entityId ?? "",
          auditUserLabel(entry),
          auditDetailsText(entry),
          entry.id,
          entry.ip ?? "",
        ]
          .join(" ")
          .toLocaleLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    })
    .sort((left, right) => {
      const delta = new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
      return Number.isFinite(delta) ? delta : 0;
    });
}

export interface AuditSummary {
  total: number;
  create: number;
  update: number;
  delete: number;
  other: number;
  failed: number;
  security: number;
}

export function summarizeAuditEntries(entries: readonly AuditEntryLike[]): AuditSummary {
  return entries.reduce<AuditSummary>(
    (summary, entry) => {
      const kind = auditActionKind(entry);
      summary.total += 1;
      if (kind !== "failed") summary[kind] += 1;
      if (kind === "failed") summary.failed += 1;
      if (moduleForAuditEntry(entry) === "security") summary.security += 1;
      return summary;
    },
    { total: 0, create: 0, update: 0, delete: 0, other: 0, failed: 0, security: 0 },
  );
}

function csvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  // Escape CSV quotes and neutralise spreadsheet formula injection.
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildAuditCsv(entries: readonly AuditEntryLike[]): string {
  const header = [
    "timestamp",
    "id",
    "module",
    "action",
    "entity",
    "record_id",
    "user_id",
    "user",
    "status",
    "ip",
    "details",
  ];
  const rows = entries.map((entry) =>
    [
      entry.createdAt,
      entry.id,
      moduleForAuditEntry(entry),
      entry.action,
      entry.entity,
      entry.entityId,
      entry.userId,
      auditUserLabel(entry),
      auditStatusForEntry(entry),
      entry.ip,
      auditDetailsText(entry),
    ]
      .map(csvCell)
      .join(","),
  );
  return [header.map(csvCell).join(","), ...rows].join("\r\n");
}

export function downloadAuditCsv(entries: readonly AuditEntryLike[], filename = "audit-log.csv"): void {
  if (typeof document === "undefined") return;
  const blob = new Blob([`\uFEFF${buildAuditCsv(entries)}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
