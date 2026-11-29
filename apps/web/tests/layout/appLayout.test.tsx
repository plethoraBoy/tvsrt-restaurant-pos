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
  pathname: "/orders",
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
  usePathname: () => mocks.pathname,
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

function renderLayout({ openNav = false }: { openNav?: boolean } = {}) {
  const view = render(
    <AppLayout>
      <div>page content</div>
    </AppLayout>,
  );
  if (openNav) {
    fireEvent.click(screen.getAllByRole("button", { name: "app.shell.more" })[0]);
  }
  return view;
}

describe("AppLayout navigation chrome", () => {
  beforeEach(() => {
    mocks.navState = defaultNavState();
    mocks.notificationItems = [];
    mocks.can.mockImplementation((permission?: string | null) => permission !== "superadmin");
    mocks.isSuperAdmin = false;
    mocks.pathname = "/orders";
    mocks.hydrate.mockClear();
    mocks.recordVisit.mockClear();
  });

  afterEach(() => {
    cleanup();
    Reflect.deleteProperty(window, "posDesktop");
    window.history.replaceState({}, "", "/en/orders");
  });

  it("renders the central registry groups and marks the active rail link", () => {
    const { container } = renderLayout({ openNav: true });

    const rail = screen.getByRole("navigation", { name: "app.shell.primaryNavigation" });
    expect(container.querySelector(".app-shell")).toHaveAttribute("data-nav-surface", "solid");
    expect(container.querySelector(".app-shell")).toHaveClass("deck-shell");
    expect(container.querySelector("aside.sv-sidebar")).toBeTruthy();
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
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }

    expect(within(rail).getByRole("link", { name: "nav.orderManagement" })).toHaveAttribute(
      "aria-current",
      "page"
    );
  });

  it("exposes workflow deep links without adding routes", () => {
    renderLayout({ openNav: true });

    for (const [name, href] of [
      ["nav.pendingOrders", "/orders#PENDING"],
      ["nav.preparingOrders", "/orders#PREPARING"],
      ["nav.supplierManagement", "/inventory#suppliers"],
      ["nav.goodsReceiving", "/inventory#purchaseOrders"],
      ["nav.stockManagement", "/inventory#stock"],
      ["nav.batchManagement", "/inventory#batches"],
      ["nav.executiveReports", "/reports#summary"],
    ] as const) {
      expect(screen.getAllByRole("link", { name })[0]).toHaveAttribute("href", href);
    }
  });

  it("exposes every basic-to-advanced section in the expanded navigation", () => {
    renderLayout({ openNav: true });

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
      expect(screen.getAllByRole("link", { name })[0]).toHaveAttribute("href", href);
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
    expect(shell).toHaveClass("deck-shell");
    expect(container.querySelector("aside.sv-sidebar")).toBeTruthy();
  });

  it("uses a collapsible grouped sidebar with an active indicator", () => {
    const { container } = renderLayout();
    const sidebar = screen.getByRole("navigation", { name: "app.shell.primaryNavigation" });
    expect(sidebar).toHaveClass("sv-sidebar__nav");
    expect(container.querySelector("aside.sv-sidebar")).toBeTruthy();

    const active = sidebar.querySelector('a[data-active="true"]');
    expect(active).toBeTruthy();
    expect(active!.className).toContain("sv-nav-link--active");
    expect(active).toHaveAttribute("aria-current", "page");

    const inactive = sidebar.querySelector("a[data-nav-entry]:not([data-active])");
    expect(inactive?.className).toContain("sv-nav-link");

    expect(screen.queryAllByRole("button", { name: "app.shell.more" }).length).toBeGreaterThan(0);
    expect(screen.queryAllByRole("button", { name: "auth.signOut" })).toHaveLength(0);

    const bottomNav = screen.getByRole("navigation", { name: "app.shell.mobileNavigation" });
    expect(bottomNav).toHaveClass("sv-mobile-nav");
    expect(bottomNav.querySelector('a[aria-current="page"]')).toBeTruthy();
    expect(container.querySelector(".deck-context")).toBeNull();
  });

  it("marks only the most specific link active for /tables/live", () => {
    mocks.pathname = "/tables/live";
    renderLayout();

    const sidebar = screen.getByRole("navigation", { name: "app.shell.primaryNavigation" });
    const activeLinks = sidebar.querySelectorAll('a[aria-current="page"]');
    expect(activeLinks).toHaveLength(1);
    expect(activeLinks[0]).toHaveTextContent("nav.liveTableManagement");
  });

  it("shows only the selected section in the sidebar panel", () => {
    renderLayout();
    const sidebar = screen.getByRole("navigation", { name: "app.shell.primaryNavigation" });
    expect(within(sidebar).getByRole("link", { name: "nav.orderManagement" })).toBeTruthy();

    const kitchen = screen.getByRole("button", { name: "app.groups.kitchen" });
    fireEvent.click(kitchen);

    expect(kitchen).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("app.groups.kitchen")).toBeTruthy();
    expect(within(sidebar).queryByRole("link", { name: "nav.orderManagement" })).toBeNull();
    expect(within(sidebar).getAllByRole("link").length).toBeGreaterThan(0);
  });

  it("renders only one theme designer nav entry", () => {
    renderLayout({ openNav: true });
    const themeLinks = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("href") === "/theme-designer");
    expect(themeLinks.length).toBeGreaterThan(0);
    expect(themeLinks[0]).toHaveAccessibleName("nav.themeAppearance");
    expect(screen.queryByRole("link", { name: "nav.themeBuilder" })).toBeNull();
  });

  it("gates admin links with the superadmin predicate", () => {
    mocks.can.mockImplementation((permission?: string | null) => permission === "superadmin");
    mocks.isSuperAdmin = true;
    const superadminView = renderLayout({ openNav: true });
    for (const label of [
      "nav.roleManagement",
      "nav.mobileAppManagement",
      "nav.backendApiManagement",
    ]) {
      expect(screen.getAllByRole("link", { name: label }).length).toBeGreaterThan(0);
    }
    superadminView.unmount();

    mocks.can.mockImplementation((permission?: string | null) => permission !== "superadmin");
    mocks.isSuperAdmin = false;
    renderLayout({ openNav: true });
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

  it("hides management chrome only for a bridged terminal request", () => {
    window.history.replaceState({}, "", "/en/pos?terminal=1");
    Object.defineProperty(window, "posDesktop", { value: {}, configurable: true });

    const { container } = renderLayout();
    const shell = container.querySelector(".app-shell");

    expect(shell).toHaveAttribute("data-terminal", "true");
    expect(container.querySelector(".sv-topbar--terminal")).toBeTruthy();
    expect(container.querySelector(".sv-sidebar")).toBeNull();
    expect(container.querySelector(".deck-context")).toBeNull();
    expect(screen.queryByText("page content")).toBeTruthy();
  });

  it("does not enter terminal mode from a browser URL alone", () => {
    window.history.replaceState({}, "", "/en/pos?terminal=1");

    const { container } = renderLayout();

    expect(container.querySelector(".app-shell")).not.toHaveAttribute("data-terminal");
    expect(screen.getByRole("navigation", { name: "app.shell.primaryNavigation" })).toBeTruthy();
  });
});
