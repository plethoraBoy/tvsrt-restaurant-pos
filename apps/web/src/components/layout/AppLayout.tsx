"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Check,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ChevronsUpDown,
  Command,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Search,
  X,
  Zap,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownSeparator,
  DropdownTrigger,
  Tooltip,
} from "@restaurant-pos/ui";
import LocaleSwitcher from "@/components/layout/LocaleSwitcher";
import NavSearchDialog from "@/components/layout/NavSearchDialog";
import NotificationCenterDialog from "@/components/layout/NotificationCenterDialog";
import ThemeSwitcher from "@/components/layout/ThemeSwitcher";
import ThemeToggle from "@/components/layout/ThemeToggle";
import BrandLogo from "@/components/shared/BrandLogo";
import BrandMark from "@/components/shared/BrandMark";
import { performLogout } from "@/components/auth/logout";
import type { BranchRecord } from "@/components/business/types";
import api from "@/lib/api";
import { cn } from "@/lib/cn";
import { connectSocket } from "@/lib/socket";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { useAuthStore } from "@/store/authStore";
import { usePermissions } from "@/hooks/usePermissions";
import { useHash } from "@/hooks/useHash";
import { useNavigationStore } from "@/store/navigationStore";
import { useThemeModeAuthority } from "@/store/themeStore";
import {
  type BuiltInNavKey,
  safeInternalHref,
  useThemeBuilderStore,
} from "@/store/themeBuilderStore";
import {
  buildBreadcrumbTrail,
  findActiveNavEntry,
  isNavItemActive,
  mobilePrimaryNavIds,
  navTarget,
  navigationSections,
  type NavEntry,
  type NavKey,
  type NavSection,
} from "@/config/navigation";

type VisibleNavItem = NavEntry & {
  label: string;
  order: number;
  visible: boolean;
};

type VisibleNavSection = Omit<NavSection, "items"> & {
  label: string;
  items: VisibleNavItem[];
};

let clockTimestamp = 0;
let clockInterval: number | undefined;
const clockListeners = new Set<() => void>();

function subscribeClock(listener: () => void) {
  clockListeners.add(listener);
  if (typeof window !== "undefined" && clockInterval === undefined) {
    clockTimestamp = Date.now();
    clockInterval = window.setInterval(() => {
      clockTimestamp = Date.now();
      clockListeners.forEach((tick) => tick());
    }, 60_000);
  }

  return () => {
    clockListeners.delete(listener);
    if (typeof window !== "undefined" && clockListeners.size === 0 && clockInterval !== undefined) {
      window.clearInterval(clockInterval);
      clockInterval = undefined;
    }
  };
}

function useClock() {
  return useSyncExternalStore(
    subscribeClock,
    () => clockTimestamp,
    () => 0,
  );
}

function subscribeNoop() {
  return () => {};
}

function getShortcutHint() {
  return typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform)
    ? "⌘K"
    : "Ctrl K";
}

function getServerShortcutHint() {
  return "Ctrl K";
}

/**
 * Brand/workspace switcher for the sidebar header. It reuses the same store
 * actions, branch query and socket wiring as BranchSelector so both controls
 * stay in sync; it only changes the presentation, not the behaviour.
 */
function WorkspaceSwitcher({ collapsed }: { collapsed: boolean }) {
  const t = useTranslations();
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const updateUser = useAuthStore((state) => state.updateUser);
  const { can, isSuperAdmin } = usePermissions();
  const canSwitch = isSuperAdmin || can("branches.view") || can("branches.manage");

  const branchesQuery = useQuery({
    queryKey: ["branches"],
    queryFn: async () => (await api.get<BranchRecord[]>("/branches")).data,
    enabled: canSwitch,
    staleTime: 60_000,
  });
  const branches = branchesQuery.data ?? [];
  const activeBranch = branches.find((branch) => branch.id === user?.branchId);
  const branchLabel = activeBranch?.name ?? user?.branchName ?? t("common.labels.allBranches");

  const selectBranch = (branch?: BranchRecord) => {
    if (!user) return;
    updateUser({ ...user, branchId: branch?.id, branchName: branch?.name });
    if (branch) connectSocket(branch.id);
    void queryClient.invalidateQueries();
  };

  const visual = (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-[var(--app-chrome-accent)] shadow-sm">
        <BrandMark width={20} surface="dark" alt="" loading="eager" />
      </span>
      {!collapsed ? (
        <span className="min-w-0 flex-1 text-left">
          <span className="block truncate text-[13px] font-semibold leading-tight text-[var(--app-chrome-fg)]">
            {t("app.name")}
          </span>
          <span className="block truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--app-chrome-muted)]">
            {t("app.shell.tagline")}
          </span>
        </span>
      ) : null}
      {!collapsed && canSwitch ? (
        <ChevronsUpDown size={14} className="shrink-0 text-[var(--app-chrome-muted)]" aria-hidden />
      ) : null}
    </>
  );

  const shellClass = cn(
    "flex min-w-0 items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--app-chrome-line)] bg-[var(--app-chrome-hover)] px-2 py-2 text-left text-[var(--app-chrome-fg)] outline-none transition-colors duration-150 hover:bg-[var(--app-chrome-active)] hover:text-[var(--app-chrome-fg)] focus-visible:ring-2 focus-visible:ring-[var(--app-chrome-fg)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--app-chrome-bg)]",
    collapsed && "justify-center px-1.5",
  );

  const tooltipLabel = `${t("app.name")} · ${branchLabel}`;

  if (!canSwitch) {
    const shell = (
      <div className={shellClass} title={tooltipLabel} aria-label={tooltipLabel}>
        {visual}
      </div>
    );
    return collapsed ? (
      <Tooltip content={tooltipLabel} side="right">
        {shell}
      </Tooltip>
    ) : (
      shell
    );
  }

  const trigger = (
    <DropdownTrigger
      className={shellClass}
      aria-label={`${t("app.shell.selectBranch")}: ${branchLabel}`}
      title={tooltipLabel}
    >
      {visual}
    </DropdownTrigger>
  );

  return (
    <Dropdown placement="bottom-start">
      {collapsed ? (
        <Tooltip content={tooltipLabel} side="right">
          {trigger}
        </Tooltip>
      ) : (
        trigger
      )}
      <DropdownContent label={t("app.shell.selectBranch")} className="w-64">
        <p className="px-2 pb-1 text-micro font-semibold uppercase tracking-wider text-muted">
          {t("app.shell.selectBranch")}
        </p>
        <DropdownItem
          icon={<Check size={14} aria-hidden />}
          onSelect={() => selectBranch(undefined)}
        >
          {t("common.labels.allBranches")}
        </DropdownItem>
        {branches.length === 0 ? (
          <p className="px-2 py-3 text-xs text-muted">
            {branchesQuery.isLoading ? t("app.shell.loadingBranches") : t("app.shell.noBranches")}
          </p>
        ) : (
          branches.map((branch) => (
            <DropdownItem
              key={branch.id}
              icon={branch.id === user?.branchId ? <Check size={14} aria-hidden /> : <MapPin size={14} aria-hidden />}
              onSelect={() => selectBranch(branch)}
            >
              <span className="flex min-w-0 flex-col">
                <span className="truncate">{branch.name}</span>
                {branch.code ? (
                  <span className="truncate text-micro text-muted">{branch.code}</span>
                ) : null}
              </span>
            </DropdownItem>
          ))
        )}
      </DropdownContent>
    </Dropdown>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const t = useTranslations();
  const locale = useLocale();
  const user = useAuthStore((state) => state.user);
  const { can } = usePermissions();
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const hash = useHash();
  const now = useClock();
  const { preference: themePreference, resolvedMode } = useThemeModeAuthority();
  const themeBuilderConfig = useThemeBuilderStore((state) => state.config);

  const hydrateNavigation = useNavigationStore((state) => state.hydrate);
  const navCollapsed = useNavigationStore((state) => state.collapsed);
  const expanded = useNavigationStore((state) => state.expanded);
  const layout = useNavigationStore((state) => state.layout);
  const mobileMode = useNavigationStore((state) => state.mobileMode);
  const surface = useNavigationStore((state) => state.surface);
  const setCollapsed = useNavigationStore((state) => state.setCollapsed);
  const toggleSection = useNavigationStore((state) => state.toggleSection);
  const recordVisit = useNavigationStore((state) => state.recordVisit);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const shortcutHint = useSyncExternalStore(subscribeNoop, getShortcutHint, getServerShortcutHint);

  // Layout presets own the collapsed state; the toggle remains available for
  // the standard/floating/topDropdown layouts.
  const collapsed =
    layout === "expanded" ? false : layout === "compact" ? true : navCollapsed;

  useEffect(() => {
    hydrateNavigation();
  }, [hydrateNavigation]);

  const visibleSections = useMemo<VisibleNavSection[]>(() => {
    const preferences = new Map(themeBuilderConfig.navigation.map((pref) => [pref.key, pref]));

    const sections: VisibleNavSection[] = navigationSections
      .map((section) => {
        const items: VisibleNavItem[] = section.items
          .map((item, index) => {
            const preference = preferences.get(item.id as BuiltInNavKey);
            const order = preference
              ? themeBuilderConfig.navigation.findIndex((entry) => entry.key === item.id)
              : index;
            return {
              ...item,
              label: preference?.label?.trim() || t(item.labelKey),
              order,
              visible: preference?.visible ?? true,
            };
          })
          .filter((item) => item.visible && can(item.permission))
          .sort((left, right) => left.order - right.order);

        return {
          id: section.id,
          labelKey: section.labelKey,
          icon: section.icon,
          label: t(section.labelKey),
          items,
        };
      })
      .filter((section) => section.items.length > 0);

    const customItems: VisibleNavItem[] = themeBuilderConfig.sections
      .filter((section) => section.visible && section.showInNav)
      .map((section, index) => ({
        id: `custom-section-${section.id}` as NavKey,
        labelKey: `custom.${section.id}`,
        icon: LayoutDashboard,
        to: safeInternalHref(section.href) ?? `/#custom-${section.id}`,
        label: section.title.trim() || t("themeBuilder.sections.newTitle"),
        order: 10_000 + index,
        visible: true,
      }));

    if (customItems.length > 0) {
      sections.push({
        id: "custom",
        labelKey: "themeBuilder.navigation.customGroup",
        icon: LayoutDashboard,
        label: t("themeBuilder.navigation.customGroup"),
        items: customItems,
      });
    }

    return sections;
  }, [t, themeBuilderConfig, can]);

  const navItems = useMemo(() => visibleSections.flatMap((section) => section.items), [visibleSections]);

  const activeEntry = useMemo(
    () => findActiveNavEntry(navItems, pathname, hash),
    [navItems, pathname, hash],
  );


  useEffect(() => {
    if (activeEntry?.id) recordVisit(activeEntry.id);
  }, [activeEntry?.id, recordVisit]);

  const isActive = useCallback(
    (entry: NavEntry) => isNavItemActive(entry, pathname, hash),
    [pathname, hash],
  );

  // One breadcrumb source for every route (including hash deep links,
  // enterprise workspaces and non-nav routes). See buildBreadcrumbTrail.
  const breadcrumb = useMemo(
    () => buildBreadcrumbTrail(pathname, hash, visibleSections),
    [pathname, hash, visibleSections],
  );
  const currentLabel = activeEntry?.label ?? breadcrumb[breadcrumb.length - 1]?.label ?? "";

  const mobileEntries = useMemo(
    () =>
      mobilePrimaryNavIds
        .map((id) => navItems.find((item) => item.id === id))
        .filter((entry): entry is VisibleNavItem => Boolean(entry?.to) && can(entry?.permission)),
    [navItems, can],
  );

  const quickEntries = useMemo(
    () =>
      navItems.filter((entry) => {
        if (!entry.to || !entry.quickAction) return false;
        const target = navTarget(entry.to ?? "");
        return !target.hash;
      }),
    [navItems],
  );

  const formattedDate = useMemo(() => {
    if (!now) return "";
    return new Intl.DateTimeFormat(locale === "ta" ? "ta-IN" : "en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(now));
  }, [now, locale]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleLogout = () => {
    void performLogout(queryClient);
    router.replace("/login");
  };

  const toggleCollapsed = () => {
    if (layout === "compact" || layout === "expanded") return;
    setCollapsed(!navCollapsed);
  };

  const renderNavItem = (item: VisibleNavItem) => {
    const Icon = item.icon;
    const active = isActive(item);
    // Hierarchy comes from the parent chevron + indented guide line on the
    // child <ul>, not from colour. Active only marks the current route.
    const className = cn(
      "nav-link gap-3 rounded-[var(--radius-md)] px-3 py-2.5 text-[13px] leading-5 text-[var(--app-chrome-muted)] outline-none transition-colors duration-150 hover:bg-[var(--app-chrome-hover)] hover:text-[var(--app-chrome-fg)] focus-visible:ring-2 focus-visible:ring-[var(--app-chrome-fg)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--app-chrome-bg)]",
      active &&
        "bg-[var(--app-chrome-active)] text-[var(--app-chrome-fg)] shadow-[inset_3px_0_0_0_var(--app-chrome-fg)] hover:bg-[var(--app-chrome-hover)] hover:text-[var(--app-chrome-fg)]",
      collapsed && "justify-center px-2 py-2.5",
    );
    const content = (
      <>
        <Icon
          size={17}
          className={cn("shrink-0 text-[var(--app-chrome-muted)]", active && "text-[var(--app-chrome-fg)]")}
          aria-hidden
        />
        {!collapsed ? (
          <span className="min-w-0 flex-1 truncate" title={item.label}>
            {item.label}
          </span>
        ) : null}
        {active && !collapsed ? (
          <span className="ms-auto size-1.5 shrink-0 rounded-full bg-[var(--app-chrome-fg)]" aria-hidden />
        ) : null}
        {collapsed && active ? <span className="sr-only">{item.label}</span> : null}
      </>
    );

    const control =
      item.action === "notifications" ? (
        <button
          type="button"
          className={className}
          data-active={active ? "true" : undefined}
          onClick={() => {
            setSearchOpen(false);
            setNotificationsOpen(true);
            setMobileOpen(false);
          }}
        >
          {content}
        </button>
      ) : (
        <Link
          href={item.to ?? "/"}
          onClick={() => {
            setMobileOpen(false);
            if (item.id) recordVisit(item.id);
          }}
          className={className}
          data-active={active ? "true" : undefined}
          aria-current={active ? "page" : undefined}
          data-nav-entry={item.id}
          data-testid={item.id === "themeAppearance" ? "theme-nav-entry" : undefined}
        >
          {content}
        </Link>
      );

    return (
      <li key={`${item.id}-${item.to ?? item.action ?? "action"}`}>
        {collapsed ? (
          <Tooltip content={item.label} side="right">
            {control}
          </Tooltip>
        ) : (
          control
        )}
      </li>
    );
  };

  return (
    <div
      className={cn(
        "app-shell flex min-h-0 overflow-hidden",
        `app-shell--${layout}`,
        `app-shell--nav-${surface}`,
      )}
      data-nav-layout={layout}
      data-mobile-nav={mobileMode}
      data-nav-surface={surface}
      data-theme-preference={themePreference}
      data-theme-mode={resolvedMode}
    >
      {mobileOpen ? (
        <button
          type="button"
          aria-label={t("common.actions.close")}
          className="fixed inset-0 z-30 bg-overlay md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      <aside
        data-collapsed={collapsed ? "true" : "false"}
        data-testid="app-sidebar"
        className={cn(
          "sidebar fixed inset-y-0 left-0 z-40 flex w-[min(var(--layout-sidebar-mobile-width),var(--layout-sidebar-mobile-viewport-max))] flex-col border-r border-[var(--app-chrome-line)] bg-[var(--app-chrome-bg)] text-[var(--app-chrome-fg)] transition-[width,transform] duration-[var(--theme-sidebar-collapse-ms)] md:static md:w-[var(--theme-sidebar-width)] md:translate-x-0",
          collapsed && "md:w-[var(--theme-sidebar-collapsed-width)]",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        {/* Brand + workspace switcher. Same behaviour as BranchSelector. */}
        <div
          className={cn(
            "flex shrink-0 items-center gap-2 border-b border-[var(--app-chrome-line)] px-4 py-4",
            collapsed && "justify-center px-2 py-3",
          )}
        >
          <div className="min-w-0 flex-1">
            <WorkspaceSwitcher collapsed={collapsed} />
          </div>
          <button
            type="button"
            className="grid size-9 shrink-0 place-items-center rounded-[var(--radius-md)] text-[var(--app-chrome-muted)] outline-none transition-colors duration-150 hover:bg-[var(--app-chrome-active)] hover:text-[var(--app-chrome-fg)] focus-visible:ring-2 focus-visible:ring-[var(--app-chrome-fg)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--app-chrome-bg)] md:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label={t("common.actions.close")}
            title={t("common.actions.close")}
          >
            <X size={18} />
          </button>
          {!collapsed ? (
            <button
              type="button"
              className="hidden size-9 shrink-0 place-items-center rounded-[var(--radius-md)] text-[var(--app-chrome-muted)] outline-none transition-colors duration-150 hover:bg-[var(--app-chrome-active)] hover:text-[var(--app-chrome-fg)] focus-visible:ring-2 focus-visible:ring-[var(--app-chrome-fg)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--app-chrome-bg)] md:grid"
              onClick={toggleCollapsed}
              aria-label={t("app.shell.collapseSidebar")}
              title={t("app.shell.collapseSidebar")}
            >
              <ChevronsLeft size={17} aria-hidden />
            </button>
          ) : null}
        </div>

        <nav
          className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 [scrollbar-color:var(--app-chrome-line)_transparent]"
          aria-label={t("app.shell.primaryNavigation")}
        >
          {visibleSections.map((section) => {
            const GroupIcon = section.icon ?? LayoutDashboard;
            const groupOpen = expanded[section.id] !== false;
            // An active child also marks its parent structurally (accent bar,
            // brighter label/chevron and guide line) — never by colour alone.
            const sectionHasActive = section.items.some((item) => isActive(item));
            return (
              <div key={section.id} className="mb-2.5 last:mb-0">
                {!collapsed ? (
                  <>
                    {/* Parent row: right chevron rotates down when expanded. */}
                    <button
                      type="button"
                      onClick={() => toggleSection(section.id)}
                      data-section-active={sectionHasActive ? "true" : undefined}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-[var(--radius-md)] px-3 py-2.5 text-left text-[var(--app-chrome-fg)] outline-none transition-colors duration-150 hover:bg-[var(--app-chrome-hover)] hover:text-[var(--app-chrome-fg)] focus-visible:ring-2 focus-visible:ring-[var(--app-chrome-fg)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--app-chrome-bg)]",
                        sectionHasActive &&
                          "bg-[var(--app-chrome-hover)] shadow-[inset_3px_0_0_0_var(--app-chrome-muted)]",
                      )}
                      aria-expanded={groupOpen}
                      title={section.label}
                    >
                      <GroupIcon
                        size={16}
                        className={cn(
                          "shrink-0 text-[var(--app-chrome-muted)]",
                          sectionHasActive && "text-[var(--app-chrome-strong)]",
                        )}
                        aria-hidden
                      />
                      <span
                        className={cn(
                          "min-w-0 flex-1 text-[12px] font-medium leading-5 tracking-[0.01em] text-[var(--app-chrome-muted)] [overflow-wrap:anywhere]",
                          sectionHasActive && "text-[var(--app-chrome-fg)]",
                        )}
                      >
                        {section.label}
                      </span>
                      <ChevronRight
                        size={15}
                        className={cn(
                          "shrink-0 text-[var(--app-chrome-muted)] transition-transform duration-200",
                          groupOpen && "rotate-90",
                          sectionHasActive && "text-[var(--app-chrome-strong)]",
                        )}
                        aria-hidden
                      />
                    </button>
                    {/* Children: indentation + thin guide line carry the hierarchy. */}
                    {groupOpen && section.items.length > 0 ? (
                      <ul
                        className={cn(
                          "ml-[20px] mt-1 space-y-1 border-l py-1 pl-3.5",
                          sectionHasActive ? "border-[var(--app-chrome-line)]" : "border-[var(--app-chrome-line)]",
                        )}
                      >
                        {section.items.map(renderNavItem)}
                      </ul>
                    ) : null}
                  </>
                ) : section.items.length > 0 ? (
                  <>
                    <div className="mx-2 my-2 h-px bg-[var(--app-chrome-line)]" role="separator" />
                    <ul className="space-y-0.5">{section.items.map(renderNavItem)}</ul>
                  </>
                ) : null}
              </div>
            );
          })}
        </nav>


      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="topbar flex h-[var(--theme-header-height)] min-h-0 shrink-0 items-center gap-2 px-3 lg:px-6">
          <button
            type="button"
            className="btn-ghost size-11 shrink-0 px-0 md:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label={t("app.shell.openNavigation")}
          >
            <Menu size={19} />
          </button>
          <button
            type="button"
            className="btn-ghost hidden size-11 shrink-0 px-0 md:inline-flex"
            onClick={toggleCollapsed}
            aria-label={t(collapsed ? "app.shell.expandSidebar" : "app.shell.collapseSidebar")}
          >
            {collapsed ? <ChevronsRight size={18} /> : <ChevronsLeft size={18} />}
          </button>

          {/* The sidebar is off-canvas on phones, so keep a compact brand in the top bar. */}
          {/* Below 375px only the symbol fits; the full wordmark returns at 375px+. */}
          <div className="mr-1 flex min-w-0 shrink-0 items-center md:hidden">
            <BrandMark
              width={28}
              surface="auto"
              alt={t("app.name")}
              loading="eager"
              className="min-[375px]:hidden"
            />
            <BrandLogo
              width={76}
              surface="auto"
              alt={t("app.name")}
              loading="eager"
              className="hidden min-[375px]:inline-block"
            />
          </div>

          <nav
            aria-label={t("app.shell.breadcrumb")}
            className="topbar-breadcrumb hidden min-w-0 flex-1 items-center lg:flex"
          >
            <ol className="flex min-w-0 items-center gap-1 text-sm text-muted">
              {breadcrumb.map((crumb, index) => {
                const last = index === breadcrumb.length - 1;
                const label = crumb.label ?? (crumb.labelKey ? t(crumb.labelKey) : "");
                return (
                  <li key={`${label}-${index}`} className="flex min-w-0 items-center gap-1">
                    {index > 0 ? (
                      <ChevronRight
                        size={14}
                        className="topbar-breadcrumb__chevron shrink-0 text-subtle"
                        aria-hidden
                      />
                    ) : null}
                    {crumb.href && !last ? (
                      <Link
                        href={crumb.href}
                        className="truncate rounded-[var(--radius-sm)] px-1 py-0.5 outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/20"
                      >
                        {label}
                      </Link>
                    ) : (
                      <span
                        aria-current={last ? "page" : undefined}
                        className={cn("truncate px-1 py-0.5", last && "font-medium text-foreground")}
                      >
                        {label}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>

          {/* Context blocks stay outside the actions row so sibling buttons
              keep a single gap utility (no measured 250px+ spread). */}

          <div className="hidden text-right text-xs text-muted 2xl:block">
            <span className="block truncate font-medium text-foreground">{currentLabel}</span>
            <span className="block tabular-nums">{formattedDate}</span>
          </div>

          <div className="topbar-actions ml-auto flex min-w-0 shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="topbar-search hidden h-9 w-56 items-center gap-2 rounded-[var(--theme-header-search-radius)] border bg-[var(--theme-search-bg)] px-2.5 text-xs text-muted shadow-sm outline-none transition-[background-color,border-color,box-shadow] hover:bg-card hover:shadow-md focus-visible:ring-2 focus-visible:ring-primary/20 xl:flex 2xl:w-64"
            >
              <span className="topbar-search__icon">
                <Search size={15} aria-hidden />
              </span>
              <span className="flex-1 truncate text-left">{t("common.actions.search")}</span>
              <span className="kbd">{shortcutHint}</span>
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="btn-ghost size-11 shrink-0 px-0 xl:hidden"
              aria-label={t("common.actions.search")}
            >
              <Search size={18} />
            </button>

            <button
              type="button"
              onClick={() => setQuickOpen(true)}
              className="btn-ghost hidden size-11 shrink-0 px-0 sm:inline-flex"
              aria-label={t("app.shell.quickActions")}
            >
              <Zap size={18} />
            </button>

            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              className="btn-ghost size-11 shrink-0 px-0"
              aria-label={t("app.shell.notifications")}
            >
              <Bell size={18} />
            </button>

            <ThemeSwitcher iconOnly className="hidden sm:inline-flex" />
            <LocaleSwitcher iconOnly className="hidden sm:inline-flex" />

            <Dropdown placement="bottom-end">
              <DropdownTrigger
                aria-label={user?.name ?? t("app.name")}
                className="group flex size-11 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-primary outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/20"
              >
                <span className="grid size-9 place-items-center rounded-full bg-primary/10 transition-colors group-hover:bg-primary/15">
                  {(user?.name ?? "?").slice(0, 1).toUpperCase()}
                </span>
              </DropdownTrigger>
              <DropdownContent label={user?.name ?? t("app.name")} className="w-56">
                <div className="border-b border-line px-2 pb-2">
                  <p className="truncate text-sm font-semibold">{user?.name}</p>
                  <p className="truncate text-xs text-muted">{user?.email}</p>
                </div>
                {/* Below sm the top-bar theme control moves here so the header fits. */}
                <div className="mt-2 flex items-center gap-2 sm:hidden">
                  <ThemeToggle />
                  <span className="text-xs font-medium text-muted">{t("appearance.label")}</span>
                </div>
                <div className="mt-2 sm:hidden">
                  <DropdownSeparator />
                </div>
                <div className="mt-2 flex gap-2 xl:hidden">
                  <LocaleSwitcher className="w-full text-xs" />
                  <ThemeSwitcher className="w-full text-xs" />
                </div>
                <div className="mt-2 xl:hidden">
                  <DropdownSeparator />
                </div>
                <DropdownItem
                  variant="danger"
                  icon={<LogOut size={14} aria-hidden />}
                  onSelect={handleLogout}
                >
                  {t("auth.signOut")}
                </DropdownItem>
              </DropdownContent>
            </Dropdown>
          </div>
        </header>

        <main
          id="main-content"
          className="app-main min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain bg-background"
        >
          {children}
        </main>

        {mobileMode === "bottom" ? (
          <nav
            aria-label={t("app.shell.mobileNavigation")}
            className="mobile-bottom-nav fixed inset-x-0 bottom-0 z-30 grid border-t border-[var(--app-chrome-line)] bg-[var(--app-chrome-bg-blur)] pb-[env(safe-area-inset-bottom)] text-[var(--app-chrome-fg)] backdrop-blur md:hidden"
            style={{
              gridTemplateColumns: `repeat(${mobileEntries.length + 1}, minmax(0, 1fr))`,
            }}
          >
            {mobileEntries.map((entry) => {
              const Icon = entry.icon;
              const active = isActive(entry);
              return (
                <Link
                  key={entry.id}
                  href={entry.to ?? "/"}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex min-h-16 flex-col items-center justify-center gap-1 px-1 pt-2 text-micro font-semibold text-[var(--app-chrome-muted)] outline-none transition-colors duration-150 hover:bg-[var(--app-chrome-hover)] hover:text-[var(--app-chrome-fg)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--app-chrome-fg)]",
                    active &&
                      "bg-[var(--app-chrome-active)] text-[var(--app-chrome-fg)] shadow-[inset_0_3px_0_0_var(--app-chrome-fg)] hover:bg-[var(--app-chrome-hover)]",
                  )}
                >
                  <Icon size={20} aria-hidden />
                  <span className="max-w-full truncate">{entry.label}</span>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex min-h-16 flex-col items-center justify-center gap-1 px-1 pt-2 text-micro font-semibold text-[var(--app-chrome-muted)] outline-none transition-colors duration-150 hover:bg-[var(--app-chrome-hover)] hover:text-[var(--app-chrome-fg)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--app-chrome-fg)]"
            >
              <Menu size={20} aria-hidden />
              <span className="max-w-full truncate">{t("app.shell.more")}</span>
            </button>
          </nav>
        ) : null}
      </div>

      <NavSearchDialog
        open={searchOpen}
        onOpenChange={setSearchOpen}
        sections={visibleSections}
        can={can}
        onOpenNotifications={() => {
          setSearchOpen(false);
          setNotificationsOpen(true);
        }}
      />

      <NotificationCenterDialog
        open={notificationsOpen}
        onOpenChange={setNotificationsOpen}
        can={can}
      />

      <Dialog open={quickOpen} onOpenChange={setQuickOpen}>
        <DialogContent closeLabel={t("common.actions.close")} className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Command size={16} aria-hidden />
              {t("app.shell.quickActions")}
            </DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2">
            {quickEntries.map((entry) => {
              const Icon = entry.icon;
              return (
                <Link
                  key={entry.id}
                  href={entry.to ?? "/"}
                  onClick={() => setQuickOpen(false)}
                  className="flex min-w-0 items-center gap-2 rounded-[var(--radius-md)] border border-line px-3 py-3 text-sm font-medium transition-colors hover:bg-surface"
                >
                  <Icon size={16} className="shrink-0 text-primary" aria-hidden />
                  <span className="truncate">{entry.label}</span>
                </Link>
              );
            })}
            {quickEntries.length === 0 ? (
              <p className="col-span-full py-4 text-center text-sm text-muted">
                {t("app.shell.noMatchingScreens")}
              </p>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
