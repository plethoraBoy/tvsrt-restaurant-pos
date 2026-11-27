import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";

const hoisted = vi.hoisted(() => ({
  can: vi.fn((permission: string) => permission.endsWith(".view") || permission === "inventory.manage"),
  useQuery: vi.fn(),
  useMutation: vi.fn(),
  useQueryClient: vi.fn(),
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ can: hoisted.can }),
}));

vi.mock("@/store/authStore", () => ({
  useAuthStore: (selector: (state: { user: { branchId?: string } | null }) => unknown) =>
    selector({ user: { branchId: "branch-1" } }),
}));

vi.mock("@tanstack/react-query", () => ({
  useQuery: (...args: unknown[]) => hoisted.useQuery(...args),
  useMutation: (...args: unknown[]) => hoisted.useMutation(...args),
  useQueryClient: () => hoisted.useQueryClient(),
}));

import BranchesPage from "../../src/app/[locale]/(app)/branches/page";
import DiscountsPage from "../../src/app/[locale]/(app)/discounts/page";
import RefundsPage from "../../src/app/[locale]/(app)/refunds/page";
import InvoicesPage from "../../src/app/[locale]/(app)/invoices/page";
import PurchaseOrdersPage from "../../src/app/[locale]/(app)/purchase-orders/page";
import ReservationsPage from "../../src/app/[locale]/(app)/reservations/page";
import AuditPage from "../../src/app/[locale]/(app)/audit/page";
import ShiftsPage from "../../src/app/[locale]/(app)/shifts/page";
import TaxesPage from "../../src/app/[locale]/(app)/taxes/page";

function setQueryData(responses: Record<string, unknown>) {
  hoisted.useQuery.mockImplementation(({ queryKey }: { queryKey: unknown[] }) => {
    const key = queryKey[0] as string;
    const data = responses[key];
    return { data, isLoading: false, isError: false };
  });
}

describe("business page configuration", () => {
  it("defines every Phase 1 page as a client component using the expected query endpoints", () => {
    const root = resolve(process.cwd(), "src/app/[locale]/(app)");
    const pages: Record<string, string[]> = {
      branches: ["useQuery", "api.get<BranchRecord[]>(\"/branches\")"],
      discounts: ["useQuery", "api.get<DiscountRecord[]>(\"/payments/discounts\")"],
      refunds: ["useQuery", "api.post<RefundRecord>(\"/payments/refund\""],
      invoices: ["useQuery", "/invoices/${row.invoice.id}/${action}"],
      "purchase-orders": ["useQuery", "api.get<PurchaseOrderRecord[]>(\"/ingredients/purchase-orders\")"],
      reservations: ["useQuery", "api.get<ReservationRecord[]>(\"/reservations\")"],
      audit: ["useQuery", "api.get<AuditLogRecord[]>(\"/audit\""],
      shifts: ["useQuery", "api.get<ShiftRecord[]>(\"/users/shifts\""],
      taxes: ["api.put<TaxConfig>(`/payments/tax-configs/${id}`"],
    };

    for (const [folder, snippets] of Object.entries(pages)) {
      const file = join(root, folder, "page.tsx");
      const source = readFileSync(file, "utf8");
      expect(source.startsWith('"use client";')).toBe(true);
      for (const snippet of snippets) expect(source).toContain(snippet);
    }

    setQueryData({});
    hoisted.useMutation.mockReturnValue({ isPending: false, mutate: vi.fn() });
    expect(typeof BranchesPage).toBe("function");
    expect(typeof DiscountsPage).toBe("function");
    expect(typeof RefundsPage).toBe("function");
    expect(typeof InvoicesPage).toBe("function");
    expect(typeof PurchaseOrdersPage).toBe("function");
    expect(typeof ReservationsPage).toBe("function");
    expect(typeof AuditPage).toBe("function");
    expect(typeof ShiftsPage).toBe("function");
    expect(typeof TaxesPage).toBe("function");
  });
});
