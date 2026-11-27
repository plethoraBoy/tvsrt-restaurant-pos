import type { ComponentProps, ReactNode } from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AppLayout from "@/components/layout/AppLayout";

type NavState = {
  hydrated: boolean;
  collapsed: boolean;
  expanded: Record<string, boolean>;
  layout: string;
  mobileMode: string;
  surface: string;
  favorites: string[];
  pinned: string[];
  recent: string[];
  hydrate: () => void;
  setCollapsed: (collapsed: boolean) => void;
  toggleSection: (section: string) => void;
  setLayout: (layout: string) => void;
  setMobileMode: (mode: string) => void;
  setSurface: (surface: string) => void;
  toggleFavorite: (id: string) => void;
  togglePinned: (id: string) => void;
  recordVisit: (id: string) => void;
  resetPersonal: () => void;
};

const defaultNavState = (): NavState => ({
  hydrated: true,
  collapsed: false,
  expanded: {},
  layout: "standard",
  mobileMode: "bottom",
  surface: "solid",
  favorites: [],
  pinned: [],
  recent: [],
  hydrate: mocks.hydrate,
  setCollapsed: mocks.setCollapsed,
  toggleSection: mocks.toggleSection,
  setLayout: mocks.setLayout,
  setMobileMode: mocks.setMobileMode,
  setSurface: mocks.setSurface,
  toggleFavorite: mocks.toggleFavorite,
  togglePinned: mocks.togglePinned,
  recordVisit: mocks.recordVisit,
  resetPersonal: vi.fn(),
});

const mocks = vi.hoisted(() => ({
  logout: vi.fn(),
  replace: vi.fn(),
  hydrate: vi.fn(),
  setCollapsed: vi.fn(),
  toggleSection: vi.fn(),
  setLayout: vi.fn(),
  setMobileMode: vi.fn(),
  setSurface: vi.fn(),
  toggleFavorite: vi.fn(),
  togglePinned: vi.fn(),
  recordVisit: vi.fn(),
  can: vi.fn((permission?: string | null) => permission !== "superadmin"),
  isSuperAdmin: false,
  navState: null as NavState | null,
  notificationItems: [] as Array<{
    id: string;
    kind: "order" | "stock" | "sync" | "info";
    title: string;
    description?: string;
    href: string;
  }>,
  user: {
    id: "1",
    name: "Ada Manager",
    email: "ada@example.com",
    role: "Manager",
    branchName: "Main branch",
  },
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "en",
}));

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: undefined, isLoading: false, isError: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }: ComponentProps<"a">) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
  usePathname: () => "/orders",
  useRouter: () => ({ replace: mocks.replace, push: vi.fn() }),
}));

vi.mock("@/store/authStore", () => ({
  useAuthStore: (selector: (state: unknown) => unknown) =>
    selector({ user: mocks.user, logout: mocks.logout, updateUser: vi.fn() }),
}));

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({
    can: mocks.can,
    isSuperAdmin: mocks.isSuperAdmin,
    permissions: [],
    user: mocks.user,
  }),
}));

vi.mock("@/hooks/useHash", () => ({ useHash: () => "" }));

vi.mock("@/store/themeStore", () => ({
  useThemeModeAuthority: () => ({
    preference: "system",
    resolvedMode: "light",
    setPreference: vi.fn(),
    applyPreference: vi.fn(),
  }),
}));

vi.mock("@/store/themeBuilderStore", () => ({
  useThemeBuilderStore: (selector: (state: unknown) => unknown) =>
    selector({ config: { navigation: [], sections: [] } }),
  safeInternalHref: (href: string) =>
    href.startsWith("/") && !href.startsWith("//") ? href : null,
}));

vi.mock("@/store/navigationStore", () => ({
  NAV_LAYOUTS: ["standard", "compact", "floating", "expanded", "horizontal", "topDropdown"],
  MOBILE_NAV_MODES: ["drawer", "bottom"],
  NAV_SURFACES: ["solid", "transparent"],
  useNavigationStore: (selector: (state: unknown) => unknown) => selector(mocks.navState),
}));

vi.mock("@/hooks/useNotificationCenter", () => ({
  useNotificationCenter: () => ({
    items: mocks.notificationItems,
    unreadCount: mocks.notificationItems.length,
    dismissed: [],
    dismissedIds: new Set<string>(),
    dismiss: vi.fn(),
    dismissAll: vi.fn(),
    isLoading: false,
  }),
}));

vi.mock("@/components/layout/LocaleSwitcher", () => ({ default: () => null }));
vi.mock("@/components/layout/ThemeSwitcher", () => ({ default: () => null }));
vi.mock("@/components/layout/ThemeToggle", () => ({ default: () => null }));

vi.mock("@restaurant-pos/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@restaurant-pos/ui")>();
  const Box = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  return {
    ...actual,
    Dialog: ({ open, children }: { open?: boolean; children?: ReactNode }) =>
      open ? <div>{children}</div> : null,
    DialogContent: Box,
    DialogHeader: Box,
    DialogTitle: Box,
    Dropdown: Box,
    DropdownContent: Box,
    DropdownItem: Box,
    DropdownSeparator: () => null,
    DropdownTrigger: Box,
    Tooltip: ({ children }: { children: ReactNode }) => <>{children}</>,
  };
});

function renderLayout() {
  return render(
    <AppLayout>
      <div>page content</div>
    </AppLayout>,
  );
}

describe("AppLayout navigation chrome", () => {
  beforeEach(() => {
    mocks.navState = defaultNavState();
    mocks.notificationItems = [];
    mocks.can.mockImplementation((permission?: string | null) => permission !== "superadmin");
    mocks.isSuperAdmin = false;
    mocks.hydrate.mockClear();
    mocks.recordVisit.mockClear();
  });

  afterEach(cleanup);

  it("renders the central registry groups and marks the active link", () => {
    const { container } = renderLayout();

    const primaryNav = screen.getByRole("navigation", { name: "app.shell.primaryNavigation" });
    expect(container.querySelector(".app-shell")).toHaveAttribute("data-nav-surface", "solid");
    expect(mocks.hydrate).toHaveBeenCalledTimes(1);
    expect(mocks.recordVisit).toHaveBeenCalledWith("orderManagement");

    for (const label of [
      "app.groups.overview",
      "app.groups.serviceOperations",
      "app.groups.kitchen",
      "app.groups.inventory",
      "app.groups.finance",
      "app.groups.customers",
      "app.groups.workforce",
      "app.groups.multiBranch",
      "app.groups.reportsBi",
      "app.groups.auditGovernance",
      "app.groups.automation",
      "app.groups.integrations",
      "app.groups.system",
    ]) {
      expect(within(primaryNav).getByText(label)).not.toBeNull();
    }

    expect(within(primaryNav).getByRole("link", { name: "nav.orderManagement" })).toHaveAttribute(
      "aria-current",
      "page"
    );
  });

  it("exposes workflow deep links without adding routes", () => {
    renderLayout();

    for (const [name, href] of [
      ["nav.pendingOrders", "/orders#PENDING"],
      ["nav.preparingOrders", "/orders#PREPARING"],
      ["nav.supplierManagement", "/inventory#suppliers"],
      ["nav.goodsReceiving", "/inventory#purchaseOrders"],
      ["nav.stockManagement", "/inventory#stock"],
      ["nav.batchManagement", "/inventory#batches"],
      ["nav.executiveReports", "/reports#summary"],
    ] as const) {
      expect(screen.getByRole("link", { name })).toHaveAttribute("href", href);
    }
  });

  it("exposes every basic-to-advanced section in the expanded navigation", () => {
    renderLayout();

    for (const [name, href] of [
      ["nav.reservations", "/reservations"],
      ["nav.syncedDrafts", "/drafts"],
      ["nav.recipeManagement", "/recipes"],
      ["nav.kitchenStations", "/stations"],
      ["nav.purchaseOrders", "/purchase-orders"],
      ["nav.wastageManagement", "/waste"],
      ["nav.shiftScheduling", "/shifts"],
      ["nav.loyaltyPrograms", "/loyalty"],
      ["nav.businessPerformance", "/analytics"],
      ["nav.branchOverview", "/branches"],
      ["nav.rewardsCoupons", "/discounts"],
      ["nav.refundManagement", "/refunds"],
      ["nav.invoiceManagement", "/invoices"],
      ["nav.taxGstManagement", "/taxes"],
      ["nav.organizationSettings", "/business-settings"],
      ["nav.auditDashboard", "/audit"],
      ["nav.themeAppearance", "/theme-designer"],
    ] as const) {
      expect(screen.getByRole("link", { name })).toHaveAttribute("href", href);
    }
    expect(screen.queryByRole("link", { name: "nav.themeBuilder" })).toBeNull();
  });

  it("applies persisted navigation layout, mobile mode and surface", () => {
    mocks.navState = {
      ...defaultNavState(),
      layout: "compact",
      mobileMode: "drawer",
      surface: "transparent",
    };

    const { container } = renderLayout();
    const shell = container.querySelector(".app-shell");

    expect(shell).toHaveAttribute("data-nav-layout", "compact");
    expect(shell).toHaveAttribute("data-mobile-nav", "drawer");
    expect(shell).toHaveAttribute("data-nav-surface", "transparent");
    expect(shell).toHaveClass("app-shell--compact");
    expect(container.querySelector(".mobile-bottom-nav")).toBeNull();
  });

  it("gives the active child and its parent distinct structural states", () => {
    const { container } = renderLayout();
    const sidebar = container.querySelector("aside.sidebar");
    expect(sidebar).toBeTruthy();

    const active = sidebar!.querySelector('nav [data-active="true"]');
    expect(active).toBeTruthy();
    // Token-driven chrome surface + left accent + bright text, not colour-only hierarchy.
    expect(active!.className).toContain("bg-[var(--app-chrome-active)]");
    expect(active!.className).toContain("shadow-[inset_3px_0_0_0_var(--app-chrome-fg)]");
    expect(active!.className).toContain("text-[var(--app-chrome-fg)]");
    expect(active!.className).toContain("hover:bg-[var(--app-chrome-hover)]");
    expect(active!.className).toContain("focus-visible:ring-[var(--app-chrome-fg)]");
    const inactive = sidebar!.querySelector("nav a[data-nav-entry]:not([data-active])");
    expect(inactive?.className).toContain("hover:bg-[var(--app-chrome-hover)]");

    const parent = sidebar!.querySelector("nav button[data-section-active]");
    expect(parent).toBeTruthy();
    expect(parent!.className).toContain("shadow-[inset_3px_0_0_0_var(--app-chrome-muted)]");
    expect(parent!.getAttribute("aria-expanded")).toBe("true");
    expect(parent!.nextElementSibling?.tagName).toBe("UL");
    expect(parent!.nextElementSibling?.className).toContain("border-l");
    expect(parent!.nextElementSibling?.className).toContain("border-[var(--app-chrome-line)]");

    // Every parent exposes chevron state and a keyboard focus ring.
    const parents = sidebar!.querySelectorAll("nav button[aria-expanded]");
    expect(parents.length).toBeGreaterThan(0);
    for (const row of parents) {
      expect(row.className).toContain("focus-visible:ring-[var(--app-chrome-fg)]");
      expect(row.querySelector("svg:last-of-type")).toBeTruthy();
    }

    // The user card is a single control: no overlapping sibling Sign out button.
    expect(sidebar!.querySelectorAll('[aria-label="auth.signOut"]').length).toBe(0);

    const bottom = container.querySelector(".mobile-bottom-nav");
    expect(bottom).toBeTruthy();
    const activeBottom = bottom!.querySelector('a[aria-current="page"]');
    expect(activeBottom).toBeTruthy();
    expect(activeBottom!.className).toContain("shadow-[inset_0_3px_0_0_var(--app-chrome-fg)]");
  });

  it("renders only one theme designer nav entry", () => {
    renderLayout();
    const themeLinks = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("href") === "/theme-designer");
    expect(themeLinks).toHaveLength(1);
    expect(themeLinks[0]).toHaveAccessibleName("nav.themeAppearance");
    expect(screen.queryByRole("link", { name: "nav.themeBuilder" })).toBeNull();
  });

  it("gates admin links with the superadmin predicate", () => {
    mocks.can.mockImplementation((permission?: string | null) => permission === "superadmin");
    mocks.isSuperAdmin = true;
    const superadminView = renderLayout();
    for (const label of [
      "nav.roleManagement",
      "nav.mobileAppManagement",
      "nav.backendApiManagement",
    ]) {
      expect(screen.getByRole("link", { name: label })).toBeTruthy();
    }
    superadminView.unmount();

    mocks.can.mockImplementation((permission?: string | null) => permission !== "superadmin");
    mocks.isSuperAdmin = false;
    renderLayout();
    for (const label of [
      "nav.roleManagement",
      "nav.mobileAppManagement",
      "nav.backendApiManagement",
    ]) {
      expect(screen.queryByRole("link", { name: label })).toBeNull();
    }

    const source = readFileSync(
      resolve(process.cwd(), "src/components/layout/AppLayout.tsx"),
      "utf8",
    );
    expect(source).not.toContain("PERMISSIONS.roles.view");
  });

  it("opens the real notification center from the bell", () => {
    mocks.notificationItems = [
      {
        id: "pending-order-1",
        kind: "order",
        title: "Order #1021 is pending",
        description: "Table 4",
        href: "/orders",
      },
    ];

    renderLayout();
    fireEvent.click(screen.getByRole("button", { name: "app.shell.notifications" }));

    expect(screen.getByText("Order #1021 is pending")).toBeTruthy();
    expect(screen.getByRole("link", { name: "app.shell.viewNotification" })).toHaveAttribute(
      "href",
      "/orders",
    );
    expect(screen.queryByText("all caught up")).toBeNull();
  });

  it("searches central navigation entries by keyword", () => {
    renderLayout();
    fireEvent.click(screen.getAllByRole("button", { name: "common.actions.search" })[0]);

    const search = screen.getByRole("combobox", { name: "common.actions.search" });
    fireEvent.change(search, { target: { value: "gst" } });

    expect(screen.getByRole("option", { name: /nav.taxGstManagement/ })).toBeTruthy();
  });
});
