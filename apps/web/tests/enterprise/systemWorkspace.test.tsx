import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ENTERPRISE_ITEM_BY_KEY, type EnterpriseNavItem } from "@restaurant-pos/shared";
import { EnterpriseSystemWorkspace } from "@/components/enterprise/EnterpriseSystemWorkspace";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  can: vi.fn(() => true),
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "en",
}));

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ can: mocks.can, isSuperAdmin: true, permissions: [], user: null }),
}));

vi.mock("@/lib/api", () => ({ default: { get: mocks.get } }));

vi.mock("@restaurant-pos/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@restaurant-pos/ui")>();
  return { ...actual, useToast: () => ({ toast: vi.fn(), dismiss: vi.fn() }) };
});

const descriptor = ENTERPRISE_ITEM_BY_KEY.get("systemHealth") as EnterpriseNavItem;
const path = "/enterprise/system/systemHealth";

const payload = {
  key: "systemHealth",
  status: "HEALTHY",
  generatedAt: "2026-01-02T03:04:05.000Z",
  sections: [
    {
      title: "Runtime",
      rows: [
        {
          name: "api",
          status: "UP",
          password: "hunter2",
          webhookUrl: "https://internal.example/hook",
          accessToken: "token-123",
          nested: { secretKey: "nested-secret", safeValue: "visible-nested" },
        },
      ],
    },
  ],
};

function renderWorkspace() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <EnterpriseSystemWorkspace descriptor={descriptor} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  mocks.can.mockReturnValue(true);
  mocks.get.mockResolvedValue({ data: payload });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("enterprise system workspace", () => {
  it("renders real status, generatedAt and safe section values only", async () => {
    renderWorkspace();

    const panel = await screen.findByTestId("enterprise-system-panel");
    expect(panel).toHaveTextContent("HEALTHY");
    expect(screen.getByTestId("enterprise-system-generated-at")).toHaveTextContent(
      "2026-01-02T03:04:05.000Z",
    );
    expect(screen.getByTestId("enterprise-system-row-0-0")).toHaveTextContent("api");

    const text = document.body.textContent ?? "";
    expect(text).not.toContain("hunter2");
    expect(text).not.toContain("https://internal.example/hook");
    expect(text).not.toContain("token-123");
    expect(text).not.toContain("nested-secret");
    expect(text).toContain("visible-nested");
  });

  it("refreshes from the system endpoint", async () => {
    renderWorkspace();
    await screen.findByTestId("enterprise-system-panel");
    expect(mocks.get).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId("enterprise-system-refresh"));
    await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(2));
    expect(mocks.get).toHaveBeenCalledWith(path);
  });
});
