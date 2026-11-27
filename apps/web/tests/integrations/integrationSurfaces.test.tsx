import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import IntegrationsPage from "@/app/[locale]/(app)/integrations/page";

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

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children?: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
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

const status = {
  enabled: true,
  auditEnabled: true,
  outboxEnabled: true,
  retry: { maxAttempts: 3, baseMs: 100, maxMs: 1000 },
  webhookPublicBaseUrl: "https://pos.example.test/",
  whatsapp: {
    enabled: true,
    configured: true,
    provider: "META",
    apiVersion: "v21",
    defaultLocale: "en",
    hasWebhookSecret: true,
  },
  payments: {
    enabled: true,
    configured: true,
    provider: "RAZORPAY",
    currency: "INR",
    captureMode: "automatic",
    hasWebhookSecret: false,
  },
};

const connections = [
  {
    id: "conn-1",
    provider: "PAYMENT_GATEWAY",
    displayName: "Razorpay primary",
    enabled: true,
    status: "CONNECTED",
    endpoint: "https://pay.example.test",
    secretRef: "PAYMENT_API_KEY",
    lastSyncAt: "2026-01-03T00:00:00.000Z",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
  },
  {
    id: "conn-2",
    provider: "WHATSAPP",
    displayName: "WhatsApp support",
    enabled: true,
    status: "CONNECTED",
    secretRef: "WHATSAPP_TOKEN_REF",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
  },
  {
    id: "conn-3",
    provider: "DELIVERY_PLATFORM",
    displayName: "Delivery partner",
    enabled: false,
    status: "DISCONNECTED",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
  },
];

const logs = [
  {
    id: "log-1",
    provider: "PAYMENT_GATEWAY",
    event: "sync.completed",
    status: "SUCCESS",
    message: "Razorpay synced",
    createdAt: "2026-01-02T00:00:00.000Z",
  },
  {
    id: "log-2",
    provider: "WEBHOOK",
    event: "signature.failed",
    status: "FAILED",
    message: "invalid signature",
    createdAt: "2026-01-03T00:00:00.000Z",
  },
];

function renderPage(hash = "") {
  window.history.replaceState({}, "", `/en/integrations${hash}`);
  window.dispatchEvent(new Event("hashchange"));
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <IntegrationsPage />
    </QueryClientProvider>,
  );
}

describe("integration web surfaces", () => {
  beforeEach(() => {
    mocks.can.mockReturnValue(true);
    mocks.get.mockImplementation((url: string) => {
      if (url === "/integrations/status") return Promise.resolve({ data: status });
      if (url === "/integrations/connections") return Promise.resolve({ data: connections });
      if (url === "/integrations/logs") return Promise.resolve({ data: logs });
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
    mocks.post.mockResolvedValue({ data: { id: "conn-new" } });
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

    expect(await screen.findByTestId("integration-summary-connections")).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByTestId("integration-summary-connections")).toHaveTextContent("2"),
    );
    expect(screen.getByTestId("integration-summary-payments")).toHaveTextContent("1");
    expect(screen.getByTestId("integration-summary-whatsapp")).toHaveTextContent("1");
    expect(screen.getByTestId("integration-summary-failures")).toHaveTextContent("1");
    expect(mocks.get).toHaveBeenCalledWith("/integrations/status");
    expect(mocks.get).toHaveBeenCalledWith("/integrations/connections");
    expect(mocks.get).toHaveBeenCalledWith("/integrations/logs");
  });

  it("scopes provider tabs to their own connections and syncs through the API", async () => {
    renderPage("#payment-gateways");

    expect(await screen.findByText("Razorpay primary")).toBeTruthy();
    expect(screen.queryByText("WhatsApp support")).toBeNull();
    expect(screen.queryByText("Delivery partner")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Sync now Razorpay primary" }));
    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith("/integrations/connections/conn-1/sync"),
    );
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Sync attempt recorded" }),
    );
  });

  it("requires confirmation before deleting a connection", async () => {
    renderPage("#payment-gateways");
    await screen.findByText("Razorpay primary");

    fireEvent.click(screen.getByRole("button", { name: "actions.delete Razorpay primary" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Delete integration connection?")).toBeTruthy();

    fireEvent.click(within(dialog).getByRole("button", { name: "actions.delete" }));
    await waitFor(() =>
      expect(mocks.delete).toHaveBeenCalledWith("/integrations/connections/conn-1"),
    );
  });

  it("accepts only secretRef metadata when creating a connection", async () => {
    renderPage("#payment-gateways");
    await screen.findByText("Razorpay primary");

    fireEvent.click(screen.getByRole("button", { name: "New connection" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Display name"), {
      target: { value: "Stripe backup" },
    });
    const secretField = within(dialog).getByLabelText("Secret reference");
    fireEvent.change(secretField, { target: { value: "supersecret-value" } });

    const save = within(dialog).getByRole("button", { name: "actions.save" });
    expect(save).toBeDisabled();

    fireEvent.change(secretField, { target: { value: "PAYMENT_API_KEY" } });
    expect(save).toBeEnabled();
    fireEvent.click(save);

    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith(
        "/integrations/connections",
        expect.objectContaining({
          provider: "PAYMENT_GATEWAY",
          displayName: "Stripe backup",
          secretRef: "PAYMENT_API_KEY",
        }),
      ),
    );
    const payload = mocks.post.mock.calls.find(
      (call: unknown[]) => call[0] === "/integrations/connections",
    )?.[1] as Record<string, unknown> | undefined;
    expect(JSON.stringify(payload)).not.toContain("supersecret-value");
    expect(payload).not.toHaveProperty("secret");
    expect(payload).not.toHaveProperty("secretValue");
  });

  it("filters logs by search from the logs endpoint", async () => {
    renderPage("#logs");
    await screen.findByText("invalid signature");

    const search = screen.getByPlaceholderText("actions.search");
    fireEvent.change(search, { target: { value: "signature" } });
    expect(screen.getByText("invalid signature")).toBeTruthy();
    expect(screen.queryByText("Razorpay synced")).toBeNull();
    expect(mocks.get).toHaveBeenCalledWith("/integrations/logs");
  });

  it("derives webhook endpoints from status without secret values", async () => {
    renderPage("#webhooks");
    expect(
      await screen.findByText("https://pos.example.test/api/integrations/webhooks/whatsapp"),
    ).toBeTruthy();
    expect(mocks.get).toHaveBeenCalledWith("/integrations/status");
  });

  it("hides the workspace when the viewer lacks permission", () => {
    mocks.can.mockReturnValue(false);
    renderPage();

    expect(screen.getByText("noPermission")).toBeTruthy();
    expect(mocks.get).not.toHaveBeenCalled();
  });
});
