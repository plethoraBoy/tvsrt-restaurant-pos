import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Redirect, Slot, usePathname, useRouter } from "expo-router";
import { useCallback, useMemo, type ComponentProps } from "react";
import { Text, View } from "react-native";
import { AppFooterNav, AppHeader, EmptyState, LoadingState, StatusBadge } from "@/components/design-system";
import { useNetworkMode } from "@/features/network/useNetworkMode";
import { decisionTarget, decideRoute, type SessionStatus } from "@/features/auth/guard";
import { canUseScreen, type ScreenKey } from "@/features/settings/screenAccess";
import { useClampedSafeAreaInsets } from "@/hooks/useClampedSafeArea";
import { useAccess } from "@/providers/AccessProvider";
import { useLocale } from "@/providers/LocaleProvider";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import { useSessionStore } from "@/store/session";

interface TabDefinition {
  key: ScreenKey;
  label: string;
  translationKey?: string;
  /** URL for the tab. Tab changes are router navigations, not local state. */
  route: string;
  icon: ComponentProps<typeof MaterialCommunityIcons>["name"];
}

const TABS: readonly TabDefinition[] = [
  {
    key: "home",
    label: "nav.dashboard",
    translationKey: "nav.dashboard",
    route: "/dashboard",
    icon: "home-outline",
  },
  {
    key: "tables",
    label: "nav.tables",
    translationKey: "nav.tables",
    route: "/tables",
    icon: "table-furniture",
  },
  {
    key: "products",
    label: "nav.menu",
    translationKey: "nav.menu",
    route: "/products",
    icon: "view-grid-outline",
  },
  {
    key: "profile",
    label: "mobile.shell.tabs.profile.label",
    translationKey: "mobile.shell.tabs.profile.label",
    route: "/profile",
    icon: "account-outline",
  },
  {
    key: "settings",
    label: "nav.settings",
    translationKey: "nav.settings",
    route: "/settings",
    icon: "tune-variant",
  },
];

const SECONDARY_TITLE_KEYS: Record<string, string> = {
  "/pos": "mobile.shell.titles.pos",
  "/cart": "mobile.shell.titles.cart",
  "/checkout": "mobile.shell.titles.checkout",
  "/orders": "nav.orders",
  "/kitchen": "nav.kitchen",
  "/customers": "nav.customers",
  "/inventory": "nav.inventory",
  "/reports": "nav.reports",
  "/shift": "nav.shifts",
};

function tabForRoute(pathname: string): TabDefinition | undefined {
  return TABS.find((tab) => tab.route === pathname);
}

/** URL-synced POS shell: the route decides the tab, Android back stays native. */
export default function AppShellLayout() {
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useLocale();
  const palette = useResolvedPalette();
  const safeArea = useClampedSafeAreaInsets();
  const network = useNetworkMode();
  const { permissions: legacyPermissions, ready: accessReady } = useAccess();
  const status = useSessionStore((state) => state.status);
  const configured = useSessionStore((state) => state.configured);
  const authenticated = useSessionStore((state) => state.authenticated);
  // PIN login stores grants in the new session store; the legacy AccessProvider
  // is only populated by the old password flow. Prefer the active session.
  const sessionPermissions = useSessionStore((state) => state.user?.permissions ?? null);
  const permissions = sessionPermissions ?? legacyPermissions;
  const accessIsReady = Boolean(sessionPermissions) || accessReady;
  const serverUrl = useSessionStore((state) => state.serverUrl);

  // Navigation is derived from backend grants only; unknown roles fail closed.
  const visibleTabs = useMemo(() => TABS.filter((tab) => canUseScreen(permissions, tab.key)), [permissions]);

  const routedTab = tabForRoute(pathname);
  const permittedRoute = routedTab && canUseScreen(permissions, routedTab.key) ? routedTab.key : undefined;
  // Detail routes (e.g. checkout) have no tab; fall back to the first permitted tab.
  const effectiveTab = visibleTabs.find((tab) => tab.key === permittedRoute) ?? visibleTabs[0];

  const handleTabChange = useCallback(
    (key: ScreenKey) => {
      const next = TABS.find((tab) => tab.key === key);
      if (!next || next.route === pathname) return;
      router.navigate(next.route as never);
    },
    [pathname, router],
  );

  const decision = decideRoute({ status: status as SessionStatus, configured, authenticated });
  if (decision === "loading" || !accessIsReady) {
    return <LoadingState label={t("mobile.shell.loading")} />;
  }
  if (decision !== "app") return <Redirect href={decisionTarget(decision) as never} />;

  return (
    <View className="flex-1 bg-background">
      <AppHeader
        title={t(SECONDARY_TITLE_KEYS[pathname] ?? effectiveTab?.translationKey ?? "mobile.shell.fallbackTitle")}
        subtitle={serverUrl ?? t("mobile.shell.notConnected")}
        topInset={safeArea.top}
        actions={
          <StatusBadge
            status={
              network.status === "connected"
                ? "online"
                : network.status === "session-expired"
                  ? "conflict"
                  : "offline"
            }
            compact
            accessibilityLabel={network.label}
          />
        }
      />

      {network.restricted ? (
        <View className="mx-3 mt-3 min-h-12 flex-row items-center gap-2 rounded-sm border border-warning bg-warning/10 px-3 py-2 md:mx-4">
          <MaterialCommunityIcons name="wifi-off" size={20} color={palette.warning} />
          <View className="min-w-0 flex-1">
            <Text className="text-label font-bold text-foreground" numberOfLines={1}>
              {network.label}
            </Text>
            <Text className="text-caption text-muted-foreground" numberOfLines={2}>
              {network.detail}
            </Text>
          </View>
        </View>
      ) : null}

      <View className="min-h-0 w-full max-w-content flex-1 self-center">
        {network.restricted ? (
          <View className="flex-1 items-center justify-center px-4">
            <EmptyState
              title={network.label}
              description={network.detail}
              icon={<MaterialCommunityIcons name="lan-disconnect" size={40} color={palette.warning} />}
              actionLabel={network.status === "session-expired" ? t("mobile.shell.signInAgain") : undefined}
              onAction={network.status === "session-expired" ? () => router.replace("/login") : undefined}
            />
          </View>
        ) : visibleTabs.length === 0 ? (
          <EmptyState
            title={t("mobile.shell.noScreens.title")}
            description={t("mobile.shell.noScreens.description")}
            icon={<MaterialCommunityIcons name="lock-outline" size={40} color={palette.mutedForeground} />}
          />
        ) : (
          <Slot />
        )}
      </View>

      <AppFooterNav
        items={visibleTabs.map((tab) => ({
          key: tab.key,
          label: tab.translationKey ? t(tab.translationKey) : tab.label,
          icon: (
            <MaterialCommunityIcons
              name={tab.icon}
              size={20}
              color={tab.key === effectiveTab?.key ? palette.primary : palette.mutedForeground}
            />
          ),
        }))}
        value={effectiveTab?.key}
        onChange={handleTabChange}
        bottomInset={safeArea.bottom}
      />
    </View>
  );
}
