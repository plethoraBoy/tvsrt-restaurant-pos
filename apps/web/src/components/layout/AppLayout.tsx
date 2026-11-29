"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Check,
  ChevronRight,
  ChevronsUpDown,
  Command,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Search,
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
} from "@restaurant-pos/ui";
import LocaleSwitcher from "@/components/layout/LocaleSwitcher";
import NavSearchDialog from "@/components/layout/NavSearchDialog";
import NotificationCenterDialog from "@/components/layout/NotificationCenterDialog";
import ThemeSwitcher from "@/components/layout/ThemeSwitcher";
import ThemeToggle from "@/components/layout/ThemeToggle";
import BrandMark from "@/components/shared/BrandMark";
import { performLogout } from "@/components/auth/logout";
import type { BranchRecord } from "@/components/business/types";
import api from "@/lib/api";
import { cn } from "@/lib/cn";
import { isDesktopTerminalRequest } from "@/lib/desktopTerminal";
import { connectSocket } from "@/lib/socket";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { useAuthStore } from "@/store/authStore";
import { usePermissions } from "@/hooks/usePermissions";
import { usePosHardwareStatus } from "@/hooks/usePosHardwareStatus";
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

function subscribeTerminal(listener: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("popstate", listener);
  return () => window.removeEventListener("popstate", listener);
}

function getServerTerminalSnapshot() {
  return false;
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
 * Branch control in the command band. It reuses the store actions, branch
 * query and socket wiring from the previous workspace switcher; only the
 * presentation changed for the Service Deck shell.
 */
function WorkspaceSwitcher() {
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
      <MapPin size={14} className="shrink-0 opacity-75" aria-hidden />
      <span className="max-w-[170px] truncate font-semibold">{branchLabel}</span>
      {canSwitch ? <ChevronsUpDown size={13} className="shrink-0 opacity-70" aria-hidden /> : null}
    </>
  );

  const shellClass =
    "deck-command__meta rounded-[3px] border border-white/20 px-2 py-1.5 outline-none transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white";

  const tooltipLabel = `${t("app.shell.selectBranch")}: ${branchLabel}`;

  if (!canSwitch) {
    return (
      <div className={shellClass} title={tooltipLabel} aria-label={tooltipLabel}>
        {visual}
      </div>
    );
  }

  return (
    <Dropdown placement="bottom-start">
      <DropdownTrigger className={shellClass} aria-label={tooltipLabel} title={tooltipLabel}>
        {visual}
      </DropdownTrigger>
      <DropdownContent label={t("app.shell.selectBranch")} className="w-64">
        <p className="px-2 pb-1 text-micro font-semibold uppercase tracking-wider text-muted">
          {t("app.shell.selectBranch")}
        </p>
        <DropdownItem icon={<Check size={14} aria-hidden />} onSelect={() => selectBranch(undefined)}>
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
                {branch.code ? <span className="truncate text-micro text-muted">{branch.code}</span> : null}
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
  const hardware = usePosHardwareStatus();
  const { preference: themePreference, resolvedMode } = useThemeModeAuthority();
  const themeBuilderConfig = useThemeBuilderStore((state) => state.config);

  const hydrateNavigation = useNavigationStore((state) => state.hydrate);
  const layout = useNavigationStore((state) => state.layout);
  const mobileMode = useNavigationStore((state) => state.mobileMode);
  const surface = useNavigationStore((state) => state.surface);
  const recordVisit = useNavigationStore((state) => state.recordVisit);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const terminalMode = useSyncExternalStore(subscribeTerminal, isDesktopTerminalRequest, getServerTerminalSnapshot);
  const shortcutHint = useSyncExternalStore(subscribeNoop, getShortcutHint, getServerShortcutHint);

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

  const railIds: NavKey[] = [
    "executiveDashboard",
    "posTerminal",
    "orderManagement",
    "tableManagement",
    "kitchenDisplaySystem",
    "inventoryDashboard",
    "salesReports",
    "staffManagement",
    "auditDashboard",
    "applicationSettings",
  ];
  const railEntries = railIds
    .map((id) => navItems.find((item) => item.id === id))
    .filter((entry): entry is VisibleNavItem => Boolean(entry?.to));

  const renderRailItem = (item: VisibleNavItem) => {
    const Icon = item.icon;
    const active = isActive(item);
    return (
      <Link
        key={`${item.id}-${item.to}`}
        href={item.to ?? "/"}
        onClick={() => {
          setMobileOpen(false);
          if (item.id) recordVisit(item.id);
        }}
        className="deck-rail__item"
        data-active={active ? "true" : undefined}
        aria-current={active ? "page" : undefined}
        data-nav-entry={item.id}
        data-testid={item.id === "themeAppearance" ? "theme-nav-entry" : undefined}
      >
        <Icon size={15} aria-hidden />
        <span>{item.label}</span>
      </Link>
    );
  };

  const renderDrawerItem = (item: VisibleNavItem) => {
    const Icon = item.icon;
    const active = isActive(item);
    return (
      <Link
        key={`${item.id}-${item.to ?? item.action ?? "action"}`}
        href={item.to ?? "/"}
        onClick={() => {
          setMobileOpen(false);
          if (item.id) recordVisit(item.id);
        }}
        className={cn(
          "flex min-h-10 items-center gap-2 rounded-[3px] px-2 text-[13px] text-muted hover:bg-surface hover:text-foreground",
          active && "bg-primary/10 font-semibold text-primary",
        )}
        data-active={active ? "true" : undefined}
        data-nav-entry={item.id}
      >
        <Icon size={15} aria-hidden />
        <span className="truncate">{item.label}</span>
      </Link>
    );
  };

  return (
    <div
      className={cn(
        "app-shell deck-shell flex min-h-0 flex-col overflow-hidden",
        `app-shell--${layout}`,
        `app-shell--nav-${surface}`,
      )}
      data-nav-layout={layout}
      data-mobile-nav={mobileMode}
      data-nav-surface={surface}
      data-theme-preference={themePreference}
      data-theme-mode={resolvedMode}
      data-terminal={terminalMode ? "true" : undefined}
    >
      <header className={cn("deck-command", terminalMode && "deck-command--terminal")}>
        <div className="deck-command__brand">
          <BrandMark width={24} surface="dark" alt={t("app.name")} loading="eager" />
          <span className="hidden text-[13px] font-semibold tracking-[0.01em] sm:block">
            {t("app.name")}
          </span>
        </div>
        <WorkspaceSwitcher />
        <div className="hidden items-center gap-4 xl:flex">
          <span className="deck-command__meta">{formattedDate}</span>
          <span className="deck-command__meta">
            <span className="size-1.5 rounded-full bg-[var(--deck-command-accent)]" aria-hidden />
            {t("app.shell.tagline")}
          </span>
          {terminalMode ? (
            <span className="deck-command__meta" title={hardware.message}>
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  hardware.printer === "online"
                    ? "bg-[var(--deck-success)]"
                    : "bg-[var(--deck-warning)]",
                )}
                aria-hidden
              />
              {t("hardware.printer")} ·{" "}
              {t(hardware.printer === "online" ? "hardware.connected" : "hardware.disconnected")}
            </span>
          ) : null}
        </div>

        <div className="deck-command__actions">
          {!terminalMode ? (
            <>
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="grid size-9 place-items-center rounded-[3px] outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white"
                aria-label={t("common.actions.search")}
                title={`${t("common.actions.search")} · ${shortcutHint}`}
              >
                <Search size={17} aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => setQuickOpen(true)}
                className="hidden size-9 place-items-center rounded-[3px] outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white sm:grid"
                aria-label={t("app.shell.quickActions")}
              >
                <Zap size={17} aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => setNotificationsOpen(true)}
                className="grid size-9 place-items-center rounded-[3px] outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white"
                aria-label={t("app.shell.notifications")}
              >
                <Bell size={17} aria-hidden />
              </button>
              <div className="hidden sm:block">
                <ThemeSwitcher iconOnly />
              </div>
              <div className="hidden sm:block">
                <LocaleSwitcher iconOnly />
              </div>
            </>
          ) : null}
          <Dropdown placement="bottom-end">
            <DropdownTrigger
              aria-label={user?.name ?? t("app.name")}
              className="grid size-9 place-items-center rounded-[3px] border border-white/20 text-[11px] font-semibold outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white"
            >
              {(user?.name ?? "?").slice(0, 1).toUpperCase()}
            </DropdownTrigger>
            <DropdownContent label={user?.name ?? t("app.name")} className="w-56">
              <div className="border-b border-line px-2 pb-2">
                <p className="truncate text-sm font-semibold">{user?.name}</p>
                <p className="truncate text-xs text-muted">{user?.email}</p>
              </div>
              {!terminalMode ? (
                <>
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
                </>
              ) : null}
              <DropdownItem variant="danger" icon={<LogOut size={14} aria-hidden />} onSelect={handleLogout}>
                {t("auth.signOut")}
              </DropdownItem>
            </DropdownContent>
          </Dropdown>
        </div>
      </header>

      {!terminalMode ? (
        <nav className="deck-rail" aria-label={t("app.shell.primaryNavigation")}>
          {railEntries.map(renderRailItem)}
          <button
            type="button"
            className="deck-rail__item ml-auto"
            onClick={() => setMobileOpen(true)}
            aria-label={t("app.shell.more")}
          >
            <Menu size={15} aria-hidden />
            <span>{t("app.shell.more")}</span>
          </button>
        </nav>
      ) : null}

      {!terminalMode ? (
        <div className="deck-context">
        <nav aria-label={t("app.shell.breadcrumb")} className="deck-context__crumbs">
          {breadcrumb.map((crumb, index) => {
            const last = index === breadcrumb.length - 1;
            const label = crumb.label ?? (crumb.labelKey ? t(crumb.labelKey) : "");
            return (
              <span key={`${label}-${index}`} className="flex min-w-0 items-center gap-1">
                {index > 0 ? <ChevronRight size={12} aria-hidden /> : null}
                {crumb.href && !last ? (
                  <Link href={crumb.href} className="truncate hover:text-foreground">
                    {label}
                  </Link>
                ) : (
                  <span className={cn("truncate", last && "deck-context__current")} aria-current={last ? "page" : undefined}>
                    {label}
                  </span>
                )}
              </span>
            );
          })}
        </nav>
        <div className="deck-context__actions">
          <span className="hidden font-medium text-foreground sm:block">{currentLabel}</span>
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="rounded-[3px] border border-line px-2 py-1 outline-none hover:bg-surface focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            {t("common.actions.search")} <span className="ml-1 text-muted">{shortcutHint}</span>
          </button>
        </div>
      </div>
      ) : null}

      <main id="main-content" className="deck-main">
        {children}
      </main>

      {!terminalMode && mobileMode === "bottom" ? (
        <nav
          aria-label={t("app.shell.mobileNavigation")}
          className="deck-rail fixed inset-x-0 bottom-0 z-30 border-t border-[var(--deck-line)] bg-[var(--deck-surface)] pb-[env(safe-area-inset-bottom)] md:hidden"
          style={{ gridTemplateColumns: `repeat(${mobileEntries.length + 1}, minmax(0, 1fr))` }}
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
                className="deck-rail__item justify-center"
                data-active={active ? "true" : undefined}
              >
                <Icon size={18} aria-hidden />
                <span className="max-w-[72px] truncate">{entry.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="deck-rail__item justify-center"
            aria-label={t("app.shell.more")}
          >
            <Menu size={18} aria-hidden />
            <span>{t("app.shell.more")}</span>
          </button>
        </nav>
      ) : null}

      {!terminalMode ? (
        <>
          <Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
        <DialogContent closeLabel={t("common.actions.close")} className="deck-sheet p-0 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">{t("app.shell.more")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pb-4">
            {visibleSections.map((section) => (
              <section key={section.id}>
                <p className="deck-eyebrow px-2">{section.label}</p>
                <div className="mt-1 space-y-0.5">{section.items.map(renderDrawerItem)}</div>
              </section>
            ))}
            {visibleSections.length === 0 ? (
              <p className="px-2 py-4 text-sm text-muted">{t("app.shell.noMatchingScreens")}</p>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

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

      <NotificationCenterDialog open={notificationsOpen} onOpenChange={setNotificationsOpen} can={can} />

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
                  className="flex min-w-0 items-center gap-2 rounded-[3px] border border-line px-3 py-3 text-sm font-medium transition-colors hover:bg-surface"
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
        </>
      ) : null}
    </div>
  );
}
