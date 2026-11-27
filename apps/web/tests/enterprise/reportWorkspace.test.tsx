import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ENTERPRISE_ITEM_BY_KEY, type EnterpriseNavItem } from "@restaurant-pos/shared";
import { EnterpriseReportWorkspace } from "@/components/enterprise/EnterpriseReportWorkspace";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  can: vi.fn(() => true),
  createObjectURL: vi.fn((blob: Blob) => `blob:report-${blob.size}`),
  revokeObjectURL: vi.fn(),
  print: vi.fn(),
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "en",
}));

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ can: mocks.can, isSuperAdmin: false, permissions: [], user: null }),
}));

vi.mock("@/lib/api", () => ({ default: { get: mocks.get } }));

vi.mock("@restaurant-pos/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@restaurant-pos/ui")>();
  return { ...actual, useToast: () => ({ toast: vi.fn(), dismiss: vi.fn() }) };
});

const descriptor = ENTERPRISE_ITEM_BY_KEY.get("branchPerformance") as EnterpriseNavItem;
const path = "/enterprise/reports/branchPerformance";

const payload = {
  reportKey: "branch-performance",
  period: { from: "2026-01-01", to: "2026-01-31" },
  branchId: "branch-1",
  rows: [
    { metric: "Revenue", value: "120000", comparison: "+5%" },
    { metric: "Orders", value: "820", comparison: "+2%" },
  ],
  summary: { revenue: "120000", orders: 820 },
};

function renderWorkspace() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <EnterpriseReportWorkspace descriptor={descriptor} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  mocks.can.mockReturnValue(true);
  mocks.get.mockResolvedValue({ data: payload });
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: mocks.createObjectURL });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: mocks.revokeObjectURL });
  Object.defineProperty(window, "print", { configurable: true, value: mocks.print });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("enterprise report workspace", () => {
  it("renders backend rows, summary cards and branch/period context", async () => {
    renderWorkspace();

    expect(await screen.findByTestId("enterprise-report-row-0")).toHaveTextContent("Revenue");
    expect(screen.getByTestId("enterprise-report-row-1")).toHaveTextContent("820");
    expect(screen.getByTestId("enterprise-report-summary")).toHaveTextContent("120000");
    expect(screen.getByTestId("enterprise-report-branch")).toHaveTextContent("branch-1");
    expect(mocks.get).toHaveBeenCalledWith(path, { params: {} });
  });

  it("exports the returned rows as CSV and prints the report", async () => {
    renderWorkspace();
    await screen.findByTestId("enterprise-report-row-0");

    fireEvent.click(screen.getByTestId("enterprise-report-export"));
    expect(mocks.createObjectURL).toHaveBeenCalledTimes(1);
    const blob = mocks.createObjectURL.mock.calls[0][0] as Blob;
    const csv = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob);
    });
    expect(csv).toContain("Revenue");
    expect(csv).toContain("120000");

    fireEvent.click(screen.getByTestId("enterprise-report-print"));
    expect(mocks.print).toHaveBeenCalledTimes(1);
  });

  it("shows the shared empty state when the report has no rows", async () => {
    mocks.get.mockResolvedValue({ data: { ...payload, rows: [], summary: {} } });
    renderWorkspace();

    expect(await screen.findByTestId("enterprise-empty")).toBeTruthy();
    expect(screen.getByTestId("enterprise-report-export")).toHaveProperty("disabled", true);
  });
});
