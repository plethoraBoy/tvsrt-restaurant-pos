import type { ComponentProps } from "react";
import { EMPTY_CHARGES } from "@restaurant-pos/pos-core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PosTerminalEnhanced from "@/components/pos/PosTerminalEnhanced";
import { listHeldDrafts, resetHeldDraftStoreForTests } from "@/lib/pos/heldDrafts";
import { usePosLayoutStore } from "@/lib/pos/layoutStore";
import { DEFAULT_TAX_RULE, useCartStore } from "@/store/cartStore";

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  enqueue: vi.fn(),
  syncQueue: vi.fn(),
  translate: (key: string, values?: Record<string, string | number>) => {
    const defaultValue = values?.defaultValue;
    let text = typeof defaultValue === "string" ? defaultValue : key;
    if (!values) return text;
    for (const [name, value] of Object.entries(values)) {
      if (name === "defaultValue") continue;
      text = text.replaceAll(`{${name}}`, String(value));
    }
    return text;
  },
  categories: [{ id: "cat-1", name: "Category" }],
  menuItems: [
    {
      id: "item-1",
      categoryId: "cat-1",
      name: "Masala Dosa",
      price: 120.5,
      taxRate: 18,
      isVeg: true,
      available: true,
      variants: [],
      addonGroups: [],
    },
  ],
  taxRule: {
    cgstRate: 9,
    sgstRate: 9,
    igstRate: 18,
    mode: "EXCLUSIVE" as const,
    interState: false,
  },
}));

vi.mock("next-intl", () => ({
  useTranslations: () => mocks.translate,
  useLocale: () => "en",
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }: ComponentProps<"a">) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/api", () => ({
  default: { post: mocks.post },
}));

vi.mock("@/lib/offlineQueue", () => ({
  enqueue: mocks.enqueue,
  syncQueue: mocks.syncQueue,
}));

vi.mock("@/hooks/usePosData", () => ({
  usePosData: () => ({
    categories: { data: mocks.categories, isLoading: false },
    menuItems: { data: mocks.menuItems, isLoading: false },
    floors: { data: [] },
    customers: { data: [] },
    taxRule: mocks.taxRule,
  }),
}));

vi.mock("@/store/authStore", () => ({
  useAuthStore: (
    selector: (state: { user?: { branchId?: string } }) => string | undefined,
  ) => selector({ user: { branchId: "branch-1" } }),
}));

// Submission tests own neither transport connectivity nor desktop hardware.
vi.mock("@/hooks/useConnectivity", () => ({
  useConnectivity: () => ({ state: "online", snapshot: { online: true } }),
}));

vi.mock("@/hooks/usePosLiveSync", () => ({
  usePosLiveSync: () => "online",
}));

vi.mock("@/lib/pos/hardware", () => ({
  getPosHardwareBridge: () => null,
  resolvePrinterStatus: () => "unavailable",
  buildNativeKitchenTicketRequest: vi.fn(),
  buildNativeReceiptRequest: vi.fn(),
}));

function renderTerminal(): void {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <PosTerminalEnhanced />
    </QueryClientProvider>,
  );
}

async function addMasalaDosa(): Promise<void> {
  fireEvent.click(await screen.findByRole("button", { name: /Masala Dosa, .*Add item/ }));
  // Simple items are added on the first tap. If the item had choices, the
  // customizer would still require its explicit add action.
  const addButton = screen.queryByRole("button", { name: /pos\.item\.add/ });
  if (addButton) fireEvent.click(addButton);
}

function postedHeaders(callIndex = 0): Record<string, string> {
  const call = mocks.post.mock.calls[callIndex];
  const config = call?.[2] as { headers?: Record<string, string> } | undefined;
  return config?.headers ?? {};
}

beforeEach(async () => {
  localStorage.clear();
  await resetHeldDraftStoreForTests();
  act(() => {
    useCartStore.setState({
      lines: [],
      notes: "",
      orderType: "TAKEAWAY",
      tableId: undefined,
      customerId: undefined,
      customerName: undefined,
      charges: { ...EMPTY_CHARGES },
      held: null,
      taxRule: DEFAULT_TAX_RULE,
      hydrated: true,
    });
    usePosLayoutStore.setState({ mode: "standard" });
  });
  Object.defineProperty(window.navigator, "onLine", {
    configurable: true,
    value: true,
  });
  mocks.post.mockReset();
  mocks.enqueue.mockReset();
  mocks.syncQueue.mockReset();
  mocks.syncQueue.mockResolvedValue({});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

afterAll(async () => {
  await resetHeldDraftStoreForTests();
});

describe("enhanced POS terminal submission", () => {
  it("resumes a held draft and submits it once with the same idempotency key", async () => {
    mocks.post.mockResolvedValue({ data: { id: "order-1", orderNumber: "ORD-1" } });
    renderTerminal();
    await addMasalaDosa();

    fireEvent.click(screen.getByRole("button", { name: "Save order" }));
    fireEvent.click(await screen.findByRole("button", { name: /Held orders/i }));
    await screen.findByRole("button", { name: /Resume Masala Dosa/ });

    const drafts = await listHeldDrafts();
    expect(drafts).toHaveLength(1);
    const draftKey = drafts[0]?.idempotencyKey;
    expect(draftKey).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Resume Masala Dosa" }));
    const placeOrder = screen.getByRole("button", { name: /pos\.cart\.placeOrder/ });
    await waitFor(() => expect(placeOrder).toBeEnabled());

    fireEvent.click(placeOrder);
    fireEvent.click(placeOrder);

    await waitFor(() => expect(mocks.post).toHaveBeenCalledTimes(1));
    expect(postedHeaders()["Idempotency-Key"]).toBe(draftKey);
    expect(mocks.enqueue).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Resume Masala Dosa" })).not.toBeInTheDocument(),
    );
  });

  it("removes a held draft from the terminal", async () => {
    renderTerminal();
    await addMasalaDosa();

    fireEvent.click(screen.getByRole("button", { name: "Save order" }));
    fireEvent.click(await screen.findByRole("button", { name: /Held orders/i }));
    await screen.findByRole("button", { name: /Resume Masala Dosa/ });
    const removeButton = screen.getByRole("button", { name: /Remove Masala Dosa/ });
    fireEvent.click(removeButton);

    // Cancel keeps the held draft intact; the Radix sheet stays mounted.
    const cancelDialog = await screen.findByRole("dialog", { name: /Remove Masala Dosa/i });
    fireEvent.click(within(cancelDialog).getByRole("button", { name: "common.actions.cancel" }));
    expect(await listHeldDrafts()).toHaveLength(1);
    expect(await screen.findByRole("button", { name: /Resume Masala Dosa/ })).toBeInTheDocument();

    // Confirm actually removes it.
    fireEvent.click(screen.getByRole("button", { name: /Remove Masala Dosa/ }));
    const confirmDialog = await screen.findByRole("dialog", { name: /Remove Masala Dosa/i });
    fireEvent.click(within(confirmDialog).getByRole("button", { name: "common.actions.delete" }));

    await waitFor(async () => {
      expect(await listHeldDrafts()).toEqual([]);
    });
    fireEvent.click(screen.getByRole("button", { name: /Held orders/i }));
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /Resume Masala Dosa/ })).not.toBeInTheDocument(),
    );
  });

  it("queues an offline order once using the submitted idempotency key", async () => {
    const onlineSpy = vi
      .spyOn(window.navigator, "onLine", "get")
      .mockReturnValue(false);
    mocks.post.mockRejectedValue(new Error("network down"));
    renderTerminal();
    await addMasalaDosa();

    const placeOrder = screen.getByRole("button", { name: /pos\.cart\.placeOrder/ });
    fireEvent.click(placeOrder);
    fireEvent.click(placeOrder);

    await waitFor(() => expect(mocks.enqueue).toHaveBeenCalledTimes(1));
    expect(mocks.post).toHaveBeenCalledTimes(1);

    const queued = mocks.enqueue.mock.calls[0]?.[0] as
      | { idempotencyKey?: string }
      | undefined;
    expect(queued?.idempotencyKey).toBe(postedHeaders()["Idempotency-Key"]);
    onlineSpy.mockRestore();
  });
});
