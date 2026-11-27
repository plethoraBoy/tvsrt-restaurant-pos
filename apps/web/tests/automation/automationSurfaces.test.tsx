import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AutomationPage from "@/app/[locale]/(app)/automation/page";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
  toast: vi.fn(),
  can: vi.fn(),
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "en",
}));

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({
    can: mocks.can,
    isSuperAdmin: true,
    permissions: [],
    user: { id: "user-1", role: "admin" },
  }),
}));

vi.mock("@/lib/api", () => ({
  default: {
    get: mocks.get,
    post: mocks.post,
    put: mocks.put,
    delete: mocks.delete,
  },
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
    DialogContent: ({ children }: { children?: ReactNode; closeLabel?: string; showClose?: boolean; [key: string]: unknown }) => (
      <div>{children}</div>
    ),
    DialogHeader: ({ children }: { children?: ReactNode }) => <Box>{children}</Box>,
    DialogTitle: ({ children }: { children?: ReactNode }) => <h2>{children}</h2>,
    DialogDescription: ({ children }: { children?: ReactNode }) => <p>{children}</p>,
    DialogFooter: ({ children }: { children?: ReactNode }) => <Box>{children}</Box>,
  };
});

const rules = [
  {
    id: "rule-1",
    name: "Low stock guard",
    description: "Watches pantry stock",
    trigger: "LOW_STOCK",
    conditions: { threshold: 5 },
    actions: [{ type: "AUDIT_EVENT" }],
    enabled: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
  },
  {
    id: "rule-2",
    name: "Expiry watch",
    description: null,
    trigger: "EXPIRY_SOON",
    conditions: {},
    actions: [],
    enabled: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
  },
];

const runs = [
  {
    id: "run-1",
    ruleId: "rule-1",
    status: "SUCCESS",
    matched: true,
    details: { matched: 1 },
    createdAt: "2026-01-02T00:00:00.000Z",
    finishedAt: "2026-01-02T00:01:00.000Z",
  },
  {
    id: "run-2",
    ruleId: "rule-1",
    status: "FAILED",
    matched: false,
    error: "timeout",
    details: null,
    createdAt: "2026-01-03T00:00:00.000Z",
    finishedAt: "2026-01-03T00:01:00.000Z",
  },
];

const approvals = [
  {
    id: "appr-1",
    title: "Approve stock rule",
    status: "PENDING",
    requestedBy: "chef-1",
    createdAt: "2026-01-02T00:00:00.000Z",
  },
];

const tasks = [
  {
    id: "task-1",
    name: "Nightly sync",
    ruleId: "rule-1",
    cadence: "0 0 * * *",
    nextRunAt: "2026-01-04T00:00:00.000Z",
    lastStatus: "SUCCESS",
    enabled: true,
  },
];

function renderPage(hash = "") {
  window.history.replaceState({}, "", `/en/automation${hash}`);
  window.dispatchEvent(new Event("hashchange"));
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AutomationPage />
    </QueryClientProvider>,
  );
}

describe("automation web surfaces", () => {
  beforeEach(() => {
    mocks.can.mockImplementation((permission: string) => {
      if (permission === "approvals.manage") return true;
      return true;
    });
    mocks.get.mockImplementation((url: string) => {
      if (url === "/automation/rules") return Promise.resolve({ data: rules });
      if (url === "/automation/approvals") return Promise.resolve({ data: approvals });
      if (url === "/automation/scheduled-tasks") return Promise.resolve({ data: tasks });
      if (url.startsWith("/automation/runs")) return Promise.resolve({ data: runs });
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
    mocks.post.mockResolvedValue({ data: { id: "run-new", status: "SUCCESS", matched: true } });
    mocks.put.mockResolvedValue({ data: {} });
    mocks.delete.mockResolvedValue({ data: {} });
    mocks.toast.mockReturnValue("toast-1");
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders dashboard counts from the real endpoints", async () => {
    renderPage();

    expect(await screen.findByTestId("automation-summary-rules")).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByTestId("automation-summary-rules")).toHaveTextContent("2"),
    );
    expect(screen.getByTestId("automation-summary-approvals")).toHaveTextContent("1");
    expect(screen.getByTestId("automation-summary-failed")).toHaveTextContent("1");
    expect(mocks.get).toHaveBeenCalledWith("/automation/rules");
    expect(mocks.get).toHaveBeenCalledWith("/automation/approvals");
    expect(mocks.get).toHaveBeenCalledWith("/automation/scheduled-tasks");
  });

  it("opens the rules hash tab and runs a rule through the real endpoint", async () => {
    renderPage("#rules");

    expect(await screen.findByText("Low stock guard")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Run now Low stock guard" }));

    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith("/automation/rules/rule-1/run"),
    );
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Workflow executed" }),
    );
  });

  it("requires confirmation before deleting a rule", async () => {
    renderPage("#rules");
    await screen.findByText("Low stock guard");

    fireEvent.click(screen.getByRole("button", { name: "actions.delete Low stock guard" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Delete workflow rule?")).toBeTruthy();

    fireEvent.click(within(dialog).getByRole("button", { name: "actions.delete" }));
    await waitFor(() =>
      expect(mocks.delete).toHaveBeenCalledWith("/automation/rules/rule-1"),
    );
  });

  it("records an approval decision with the contract payload", async () => {
    renderPage("#approvals");
    await screen.findByText("Approve stock rule");

    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith("/automation/approvals/appr-1/decide", {
        decision: "APPROVE",
      }),
    );
  });

  it("runs a scheduled task from the scheduled-tasks tab", async () => {
    renderPage("#scheduled-tasks");
    await screen.findByText("Nightly sync");

    fireEvent.click(screen.getByRole("button", { name: "Run now Nightly sync" }));
    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith("/automation/scheduled-tasks/task-1/run"),
    );
  });

  it("shows only failed runs and retries them with confirmation", async () => {
    renderPage("#failed-jobs");

    expect(await screen.findByText("run-2")).toBeTruthy();
    expect(screen.queryByText("run-1")).toBeNull();
    expect(mocks.get).toHaveBeenCalledWith("/automation/runs", { params: { status: "FAILED" } });

    fireEvent.click(screen.getByRole("button", { name: "Retry failed run run-2" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "actions.retry" }));
    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith("/automation/runs/run-2/retry"),
    );
  });

  it("hides the workspace when the viewer lacks permission", () => {
    mocks.can.mockReturnValue(false);
    renderPage();

    expect(screen.getByText("noPermission")).toBeTruthy();
    expect(mocks.get).not.toHaveBeenCalled();
  });
});
