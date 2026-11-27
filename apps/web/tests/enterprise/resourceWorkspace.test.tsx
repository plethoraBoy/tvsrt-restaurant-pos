import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ENTERPRISE_ITEM_BY_KEY,
  type EnterpriseNavItem,
} from "@restaurant-pos/shared";
import { EnterpriseResourceWorkspace } from "@/components/enterprise/EnterpriseResourceWorkspace";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
  toast: vi.fn(() => "toast-1"),
  can: vi.fn((permission?: string) => Boolean(permission)),
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "en",
}));

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ can: mocks.can, isSuperAdmin: false, permissions: [], user: null }),
}));

vi.mock("@/lib/api", () => ({
  default: { get: mocks.get, post: mocks.post, patch: mocks.patch, delete: mocks.delete },
}));

vi.mock("@restaurant-pos/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@restaurant-pos/ui")>();
  const Box = ({ children, ...props }: { children?: ReactNode; [key: string]: unknown }) => (
    <div {...props}>{children}</div>
  );
  return {
    ...actual,
    useToast: () => ({ toast: mocks.toast, dismiss: vi.fn() }),
    Dialog: ({ open, children }: { open?: boolean; children?: ReactNode }) =>
      open ? <div role="dialog">{children}</div> : null,
    DialogContent: ({ children, ...props }: { children?: ReactNode; [key: string]: unknown }) => (
      <div data-testid={props["data-testid"] as string} className={props.className as string}>
        {children}
      </div>
    ),
    DialogHeader: Box,
    DialogTitle: ({ children }: { children?: ReactNode }) => <h2>{children}</h2>,
    DialogDescription: ({ children }: { children?: ReactNode }) => <p>{children}</p>,
    DialogFooter: Box,
  };
});

const descriptor = ENTERPRISE_ITEM_BY_KEY.get("customReportBuilder") as EnterpriseNavItem;
const path = "/enterprise/resources/customReportBuilder";
const rows = [
  {
    id: "report-1",
    name: "Daily sales",
    code: "DS-1",
    status: "ACTIVE",
    branchId: "branch-1",
    createdAt: "2026-01-02T10:00:00.000Z",
  },
];

function renderWorkspace() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <EnterpriseResourceWorkspace descriptor={descriptor} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  mocks.can.mockReturnValue(true);
  mocks.get.mockResolvedValue({
    data: { items: rows, total: rows.length, page: 1, pageSize: 25 },
  });
  mocks.post.mockResolvedValue({ data: { id: "new-1" } });
  mocks.patch.mockResolvedValue({ data: { id: "report-1" } });
  mocks.delete.mockResolvedValue({ data: {} });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("enterprise resource workspace", () => {
  it("renders real backend rows and the documented endpoint", async () => {
    renderWorkspace();

    expect(await screen.findByTestId("enterprise-resource-row-report-1")).toHaveTextContent("Daily sales");
    expect(screen.getByTestId("enterprise-resource-total")).toHaveTextContent("1");
    expect(mocks.get).toHaveBeenCalledWith(path, expect.objectContaining({ params: expect.any(Object) }));
  });

  it("shows the shared empty state when the backend returns no records", async () => {
    mocks.get.mockResolvedValue({ data: { items: [], total: 0, page: 1, pageSize: 25 } });
    renderWorkspace();

    expect(await screen.findByTestId("enterprise-empty")).toBeTruthy();
    expect(screen.queryByTestId("enterprise-resource-table")).toBeNull();
  });

  it("validates required and JSON fields before creating a record", async () => {
    renderWorkspace();
    fireEvent.click(await screen.findByTestId("enterprise-resource-create"));

    fireEvent.change(screen.getByTestId("enterprise-field-payload"), { target: { value: "{not json" } });
    fireEvent.click(screen.getByTestId("enterprise-form-submit"));

    expect(await screen.findByText("json.required")).toBeTruthy();
    expect(screen.getByText("json.invalid")).toBeTruthy();
    expect(mocks.post).not.toHaveBeenCalled();

    fireEvent.change(screen.getByTestId("enterprise-field-name"), { target: { value: "New report" } });
    fireEvent.change(screen.getByTestId("enterprise-field-payload"), { target: { value: '{"a":1}' } });
    fireEvent.click(screen.getByTestId("enterprise-form-submit"));

    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith(
        path,
        expect.objectContaining({ name: "New report", payload: { a: 1 } }),
      ),
    );
  });

  it("requires confirmation before delete and honours cancel", async () => {
    renderWorkspace();
    await screen.findByTestId("enterprise-row-delete-report-1");

    fireEvent.click(screen.getByTestId("enterprise-row-delete-report-1"));
    expect(screen.getByTestId("enterprise-delete-dialog")).toHaveTextContent("report-1");
    fireEvent.click(screen.getByTestId("enterprise-delete-cancel"));
    expect(mocks.delete).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId("enterprise-row-delete-report-1"));
    fireEvent.click(screen.getByTestId("enterprise-delete-confirm"));
    await waitFor(() => expect(mocks.delete).toHaveBeenCalledWith(`${path}/report-1`));
  });

  it("restores an archived record through the restore endpoint", async () => {
    renderWorkspace();
    fireEvent.click(await screen.findByTestId("enterprise-row-restore-report-1"));

    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith(`${path}/report-1/restore`, {}));
  });

  it("hides write actions when UX permissions do not allow them", async () => {
    mocks.can.mockImplementation((permission?: string) => permission === descriptor.permission);
    renderWorkspace();

    expect(await screen.findByTestId("enterprise-resource-row-report-1")).toBeTruthy();
    expect(screen.queryByTestId("enterprise-resource-create")).toBeNull();
    expect(screen.queryByTestId("enterprise-row-edit-report-1")).toBeNull();
    expect(screen.queryByTestId("enterprise-row-delete-report-1")).toBeNull();
    expect(screen.queryByTestId("enterprise-row-restore-report-1")).toBeNull();
  });

  it("blocks the query entirely when view permission is missing", () => {
    mocks.can.mockReturnValue(false);
    renderWorkspace();

    expect(screen.getByTestId("enterprise-permission-denied")).toBeTruthy();
    expect(mocks.get).not.toHaveBeenCalled();
  });
});
