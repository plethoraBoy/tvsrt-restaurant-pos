/**
 * Client-side helpers for the frozen enterprise API contract.
 *
 * Shapes mirror `docs/API_CONTRACTS.md`:
 *  - resources: `{ items, total, page, pageSize, descriptor }`
 *  - reports:   `{ reportKey, period, branchId, rows, summary }`
 *  - systems:   `{ key, status, generatedAt, sections }`
 *
 * Nothing here fabricates data. The normalizers only accept what the backend
 * returned and keep client rendering defensive against unexpected shapes.
 */
import {
  ENTERPRISE_ITEM_BY_KEY,
  ENTERPRISE_REPORT_KEYS,
  ENTERPRISE_RESOURCE_KEYS,
  ENTERPRISE_SYSTEM_KEYS,
  type EnterpriseField,
  type EnterpriseNavItem,
} from "@restaurant-pos/shared";

export type EnterpriseRecord = { id?: string | number; [key: string]: unknown };

export interface EnterpriseFilterValues {
  branchId: string;
  status: string;
  search: string;
  from: string;
  to: string;
  page: number;
  pageSize: number;
}

export interface EnterpriseListResponse {
  items: EnterpriseRecord[];
  total: number;
  page: number;
  pageSize: number;
}

export interface EnterpriseSummaryCard {
  label: string;
  value: string;
}

export interface EnterpriseReportResponse {
  reportKey: string;
  period: unknown;
  branchId: string | null;
  rows: EnterpriseRecord[];
  summary: EnterpriseSummaryCard[];
}

export interface EnterpriseSystemValue {
  label: string;
  value: unknown;
}

export interface EnterpriseSystemSection {
  key: string;
  title: string;
  rows: EnterpriseRecord[];
  values: EnterpriseSystemValue[];
}

export interface EnterpriseSystemResponse {
  key: string;
  status: string | null;
  generatedAt: string | null;
  sections: EnterpriseSystemSection[];
}

export type EnterpriseFieldErrorCode = "required" | "invalidJson" | "invalidNumber";
export type EnterpriseFieldValues = Record<string, string | boolean>;

export const EMPTY_ENTERPRISE_FILTERS: EnterpriseFilterValues = {
  branchId: "",
  status: "",
  search: "",
  from: "",
  to: "",
  page: 1,
  pageSize: 25,
};

export const ENTERPRISE_WORKSPACE_KEYS: readonly string[] = [
  ...new Set([...ENTERPRISE_RESOURCE_KEYS, ...ENTERPRISE_REPORT_KEYS, ...ENTERPRISE_SYSTEM_KEYS]),
];

/** Keys whose values must never be rendered, even if the backend over-shares. */
const SENSITIVE_KEY = /url|password|secret|token|credential|api[_-]?key|authorization|private/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return isRecord(value) ? value : null;
}

function toPositiveInteger(value: unknown, fallback: number): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function keyFromRoute(route: string): string {
  return route.split("/").filter(Boolean).pop() ?? "";
}

/**
 * Resolve either the canonical camelCase catalog key or the kebab-case route
 * segment so both `/enterprise/waitlistManagement` (pre-rendered) and the
 * documented `/enterprise/waitlist-management` URL work.
 */
export function resolveEnterpriseDescriptor(param: string): EnterpriseNavItem | undefined {
  if (!param) return undefined;
  const direct = ENTERPRISE_ITEM_BY_KEY.get(param);
  if (direct && ENTERPRISE_WORKSPACE_KEYS.includes(direct.key)) return direct;
  return ENTERPRISE_WORKSPACE_KEYS.map((key) => ENTERPRISE_ITEM_BY_KEY.get(key)).find(
    (item): item is EnterpriseNavItem => Boolean(item && keyFromRoute(item.route) === param),
  );
}

export function enterpriseResourcePath(key: string): string {
  return `/enterprise/resources/${encodeURIComponent(key)}`;
}

export function enterpriseReportPath(key: string): string {
  return `/enterprise/reports/${encodeURIComponent(key)}`;
}

export function enterpriseSystemPath(key: string): string {
  return `/enterprise/system/${encodeURIComponent(key)}`;
}

/** UX-only write gate. The backend permission guard remains authoritative. */
export function workspaceWritePermission(permission: string, action: "create" | "write"): string {
  if (!permission || permission === "superadmin") return permission;
  if (action === "create" && !permission.endsWith(".create") && permission.endsWith(".view")) {
    return `${permission.slice(0, -".view".length)}.create`;
  }
  if (permission.endsWith(".manage") || permission.endsWith(".create")) return permission;
  if (permission.endsWith(".view")) return `${permission.slice(0, -".view".length)}.manage`;
  return `${permission}.manage`;
}

export function isSafeKey(key: string): boolean {
  return !SENSITIVE_KEY.test(key);
}

/** Strip secret-looking keys recursively before any value reaches the DOM. */
export function sanitizeValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizeValue);
  const record = asRecord(value);
  if (!record) return value;
  return Object.fromEntries(
    Object.entries(record)
      .filter(([key]) => isSafeKey(key))
      .map(([key, nested]) => [key, sanitizeValue(nested)]),
  );
}

export function sanitizeRecord(record: EnterpriseRecord): EnterpriseRecord {
  const sanitized = sanitizeValue(record);
  return isRecord(sanitized) ? (sanitized as EnterpriseRecord) : {};
}

export function humanizeColumn(key: string): string {
  return key
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^./, (letter) => letter.toUpperCase());
}

export function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  const sanitized = sanitizeValue(value);
  try {
    return JSON.stringify(sanitized) ?? String(sanitized);
  } catch {
    return String(sanitized);
  }
}

export function normalizeListResponse(payload: unknown): EnterpriseListResponse {
  const root = asRecord(payload) ?? {};
  const rawItems = Array.isArray(payload)
    ? payload
    : root.items ?? root.data ?? root.rows ?? root.records ?? [];
  const items = (Array.isArray(rawItems) ? rawItems : [])
    .filter(isRecord)
    .map((item) => sanitizeRecord(item as EnterpriseRecord));
  const meta = asRecord(root.meta) ?? {};
  const pagination = asRecord(root.pagination) ?? {};
  return {
    items,
    total: toPositiveInteger(root.total ?? root.count ?? meta.total ?? pagination.total, items.length),
    page: toPositiveInteger(root.page ?? pagination.page, EMPTY_ENTERPRISE_FILTERS.page),
    pageSize: toPositiveInteger(
      root.pageSize ?? pagination.pageSize ?? meta.pageSize,
      EMPTY_ENTERPRISE_FILTERS.pageSize,
    ),
  };
}

export function normalizeSummary(summary: unknown): EnterpriseSummaryCard[] {
  if (Array.isArray(summary)) {
    return summary.map((item, index) => {
      const record = asRecord(item);
      const label = record
        ? String(record.label ?? record.name ?? record.title ?? record.key ?? `Metric ${index + 1}`)
        : `Metric ${index + 1}`;
      const value = record ? record.value ?? record.count ?? record.total ?? record.amount : item;
      return { label, value: displayValue(value) };
    });
  }
  const record = asRecord(summary);
  if (!record) return [];
  return Object.entries(record)
    .filter(([key]) => isSafeKey(key))
    .map(([key, value]) => ({ label: humanizeColumn(key), value: displayValue(value) }));
}

export function normalizeReportResponse(payload: unknown, fallbackKey: string): EnterpriseReportResponse {
  // Platform enterprise_report returns EnterpriseRecord[]; normalize into report rows.
  if (Array.isArray(payload)) {
    const rows = payload.filter(isRecord).map((item) => {
      const record = item as EnterpriseRecord;
      const nested = asRecord(record.payload);
      const base: EnterpriseRecord = { id: record.id, name: record.name, status: record.status };
      return sanitizeRecord(nested ? { ...base, ...nested } : record);
    });
    return { reportKey: fallbackKey, period: null, branchId: null, rows, summary: [] };
  }

  const root = asRecord(payload) ?? {};
  const rawRows = root.rows ?? root.data ?? root.items ?? [];
  const rows = (Array.isArray(rawRows) ? rawRows : [])
    .filter(isRecord)
    .map((row) => {
      const record = row as EnterpriseRecord;
      const nested = asRecord(record.payload);
      return sanitizeRecord(nested && ("name" in record || "status" in record) ? { id: record.id, name: record.name, status: record.status, ...nested } : record);
    });
  const branch = root.branchId ?? root.branch ?? null;
  return {
    reportKey: typeof root.reportKey === "string" ? root.reportKey : fallbackKey,
    period: root.period ?? null,
    branchId: branch === null || branch === undefined ? null : displayValue(branch),
    rows,
    summary: normalizeSummary(root.summary ?? root.metrics),
  };
}

export function normalizeSystemResponse(payload: unknown, fallbackKey: string): EnterpriseSystemResponse {
  const root = asRecord(payload) ?? {};
  const rawSections = Array.isArray(payload) ? payload : root.sections ?? root.data ?? [];
  const reservedSectionKeys = new Set(["key", "id", "title", "name", "rows", "items", "data", "entries"]);
  const sections = (Array.isArray(rawSections) ? rawSections : []).map((rawSection, index) => {
    const section: Record<string, unknown> = asRecord(rawSection) ?? { value: rawSection };
    const sectionKey = String(section.key ?? section.id ?? section.title ?? `section-${index + 1}`);
    const rawRows = section.rows ?? section.items ?? section.data ?? section.entries;
    const rows = (Array.isArray(rawRows) ? rawRows : [])
      .filter(isRecord)
      .map((row) => sanitizeRecord(row as EnterpriseRecord));
    const values: EnterpriseSystemValue[] = Object.entries(section)
      .filter(([key]) => isSafeKey(key) && !reservedSectionKeys.has(key))
      .map(([key, value]) => ({ label: humanizeColumn(key), value: sanitizeValue(value) }));
    return {
      key: sectionKey,
      title: String(section.title ?? section.name ?? humanizeColumn(sectionKey)),
      rows,
      values,
    };
  });
  const generatedAt = root.generatedAt ?? root.generated_at ?? null;
  return {
    key: typeof root.key === "string" ? root.key : fallbackKey,
    status: root.status === null || root.status === undefined ? null : displayValue(root.status),
    generatedAt: typeof generatedAt === "string" ? generatedAt : null,
    sections,
  };
}

export function requestParams(
  filters: EnterpriseFilterValues,
  options: { pagination?: boolean } = {},
): Record<string, string | number> {
  const params: Record<string, string | number> = {};
  if (filters.branchId) params.branchId = filters.branchId;
  if (filters.status) params.status = filters.status;
  if (filters.search) params.search = filters.search;
  if (filters.from) params.from = filters.from;
  if (filters.to) params.to = filters.to;
  if (options.pagination !== false) {
    params.page = filters.page;
    params.pageSize = filters.pageSize;
  }
  return params;
}

export function validateEnterpriseFields(
  fields: readonly EnterpriseField[],
  values: EnterpriseFieldValues,
): Record<string, EnterpriseFieldErrorCode> {
  const errors: Record<string, EnterpriseFieldErrorCode> = {};
  for (const field of fields) {
    const value = values[field.name];
    const empty = value === undefined || value === "" || value === null;
    if (field.required && empty) {
      errors[field.name] = "required";
      continue;
    }
    if (empty) continue;
    if (field.type === "json") {
      try {
        JSON.parse(String(value));
      } catch {
        errors[field.name] = "invalidJson";
      }
    } else if (field.type === "number" || field.type === "currency") {
      const parsed = Number(value);
      if (!Number.isFinite(parsed)) errors[field.name] = "invalidNumber";
    }
  }
  return errors;
}

export function buildFieldPayload(
  fields: readonly EnterpriseField[],
  values: EnterpriseFieldValues,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const field of fields) {
    const value = values[field.name];
    if (value === undefined || value === "") continue;
    if (field.type === "boolean") payload[field.name] = value === true || value === "true";
    else if (field.type === "number" || field.type === "currency") payload[field.name] = Number(value);
    else if (field.type === "json") payload[field.name] = JSON.parse(String(value));
    else payload[field.name] = String(value);
  }
  return payload;
}

export function csvCell(value: unknown): string {
  const text = displayValue(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows: readonly EnterpriseRecord[], columns?: readonly string[]): string {
  const keys = (columns && columns.length ? columns : [...new Set(rows.flatMap((row) => Object.keys(row)))])
    .filter(isSafeKey);
  const header = keys.map((key) => csvCell(humanizeColumn(key))).join(",");
  const body = rows.map((row) => keys.map((key) => csvCell(row[key])).join(","));
  return [header, ...body].join("\r\n");
}

export function downloadCsv(content: string, filename: string): void {
  if (typeof document === "undefined" || typeof URL.createObjectURL !== "function") return;
  const blob = new Blob(["\uFEFF", content], { type: "text/csv;charset=utf-8" });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(href);
}

/** Table columns come from the descriptor; ignore sensitive names defensively. */
export function visibleColumns(descriptor: EnterpriseNavItem): string[] {
  return descriptor.columns.filter(isSafeKey);
}
