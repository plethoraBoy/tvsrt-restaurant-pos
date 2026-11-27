import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AUDIT_MODULES,
  auditActionKind,
  auditDetailsText,
  auditStatusForEntry,
  auditUserLabel,
  buildAuditCsv,
  emptyAuditFilters,
  filterAuditEntries,
  moduleForAuditEntry,
  summarizeAuditEntries,
  type AuditEntryLike,
} from "@/lib/audit";

const entries: AuditEntryLike[] = [
  {
    id: "a1",
    action: "CREATE",
    entity: "MenuItem",
    entityId: "item-1",
    userId: "u-1",
    user: { name: "Ada" },
    details: '{"name":"Masala Dosa"}',
    after: '{"price":120}',
    createdAt: "2026-01-02T10:00:00.000Z",
  },
  {
    id: "a2",
    action: "LOGIN_FAILED",
    entity: "auth",
    entityId: null,
    userId: "u-2",
    details: "denied",
    createdAt: "2026-01-03T10:00:00.000Z",
  },
  {
    id: "a3",
    action: "DELETE",
    entity: "Product",
    entityId: "p-1",
    userId: "u-9",
    details: "=HYPERLINK(\"bad\",\"click\")",
    before: '{"name":"Old item"}',
    createdAt: "2026-01-01T10:00:00.000Z",
  },
  {
    id: "a4",
    action: "UPDATE",
    entity: "Order",
    entityId: "order-1",
    user: { email: "manager@example.com" },
    details: '{"status":"SERVED"}',
    createdAt: "2026-01-04T10:00:00.000Z",
  },
];

describe("audit dashboard helpers", () => {
  it("classifies modules, action kinds and statuses from real log fields", () => {
    expect(moduleForAuditEntry(entries[0])).toBe("products");
    expect(moduleForAuditEntry(entries[1])).toBe("security");
    expect(moduleForAuditEntry(entries[3])).toBe("orders");
    expect(auditActionKind(entries[0])).toBe("create");
    expect(auditActionKind(entries[2])).toBe("delete");
    expect(auditActionKind(entries[3])).toBe("update");
    expect(auditStatusForEntry(entries[1])).toBe("failed");
    expect(auditStatusForEntry(entries[0])).toBe("success");
    expect(auditUserLabel(entries[0])).toBe("Ada");
    expect(auditUserLabel(entries[2])).toBe("u-9");
    expect(auditDetailsText(entries[0])).toBe("name: Masala Dosa");
  });

  it("filters by every dashboard dimension and always sorts newest first", () => {
    expect(filterAuditEntries(entries, emptyAuditFilters).map((entry) => entry.id)).toEqual([
      "a4",
      "a2",
      "a1",
      "a3",
    ]);

    expect(
      filterAuditEntries(entries, { ...emptyAuditFilters, module: "products" }).map((entry) => entry.id),
    ).toEqual(["a1", "a3"]);
    expect(
      filterAuditEntries(entries, { ...emptyAuditFilters, status: "failed" }).map((entry) => entry.id),
    ).toEqual(["a2"]);
    expect(
      filterAuditEntries(entries, { ...emptyAuditFilters, action: "delete" }).map((entry) => entry.id),
    ).toEqual(["a3"]);
    expect(
      filterAuditEntries(entries, { ...emptyAuditFilters, user: "manager@example" }).map(
        (entry) => entry.id,
      ),
    ).toEqual(["a4"]);
    expect(
      filterAuditEntries(entries, { ...emptyAuditFilters, recordId: "p-1" }).map((entry) => entry.id),
    ).toEqual(["a3"]);
    expect(
      filterAuditEntries(entries, {
        ...emptyAuditFilters,
        from: "2026-01-02",
        to: "2026-01-02",
      }).map((entry) => entry.id),
    ).toEqual(["a1"]);
    expect(
      filterAuditEntries(entries, { ...emptyAuditFilters, search: "masala" }).map((entry) => entry.id),
    ).toEqual(["a1"]);
  });

  it("builds drill-down summary counts from all returned rows", () => {
    expect(summarizeAuditEntries(entries)).toEqual({
      total: 4,
      create: 1,
      update: 1,
      delete: 1,
      other: 0,
      failed: 1,
      security: 1,
    });
  });

  it("exports a safe CSV of the filtered rows", () => {
    const csv = buildAuditCsv(filterAuditEntries(entries, { ...emptyAuditFilters, module: "products" }));
    const lines = csv.split("\r\n");

    expect(lines[0]).toBe(
      '"timestamp","id","module","action","entity","record_id","user_id","user","status","ip","details"',
    );
    expect(lines).toHaveLength(3);
    expect(csv).toContain('"products"');
    expect(csv).toContain('"Ada"');
    expect(csv).toContain("'=HYPERLINK(");
    expect(csv).not.toContain('"=HYPERLINK(');
  });

  it("reads audit rows from the real backend endpoint and renders drill-down/detail UI", () => {
    const source = readFileSync(
      resolve(process.cwd(), "src/app/[locale]/(app)/audit/page.tsx"),
      "utf8",
    );

    expect(source).toContain('api.get<AuditLogRecord[]>("/audit"');
    expect(source).toContain("data-audit-summary");
    expect(source).toContain("downloadAuditCsv(visible");
    expect(source).toContain("prettyValue(selected.before)");
    expect(source).toContain("prettyValue(selected.after)");
    expect(source).not.toContain("mockAudit");
    expect(AUDIT_MODULES.some((module) => module.id === "all")).toBe(true);
  });
});
