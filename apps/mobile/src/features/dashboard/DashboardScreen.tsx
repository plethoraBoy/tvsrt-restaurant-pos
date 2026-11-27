import { MaterialCommunityIcons } from "@expo/vector-icons";
import { formatDateTime } from "@restaurant-pos/shared";
import { useRouter } from "expo-router";
import { useMemo, type ComponentProps } from "react";
import { RefreshControl, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Badge,
  Button,
  EmptyState,
  Skeleton,
  SkeletonLine,
  type BadgeTone,
} from "@/components/design-system";
import { canUseScreen, type ScreenKey } from "@/features/settings/screenAccess";
import { decimalToMinor } from "@/lib/api/orders";
import { friendlyApiMessage } from "@/lib/api/errors";
import { formatMoney, formatQuantity } from "@/lib/money";
import { useLocale } from "@/providers/LocaleProvider";
import { useSessionStore } from "@/store/session";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import { SimpleBarChart } from "@/features/reports/SimpleBarChart";
import { useDashboardScreenData } from "./hooks";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

const QUICK_ACTIONS: readonly { key: ScreenKey; label: string; icon: IconName; href: string }[] = [
  { key: "sell", label: "New sale", icon: "cart-outline", href: "/pos" },
  { key: "orders", label: "Orders", icon: "receipt-outline", href: "/orders" },
  { key: "kitchen", label: "Kitchen", icon: "chef-hat", href: "/kitchen" },
  { key: "inventory", label: "Stock", icon: "package-variant", href: "/inventory" },
  { key: "tables", label: "Tables", icon: "table-furniture", href: "/tables" },
];

function ticketTone(status: string): BadgeTone {
  const value = status.toUpperCase();
  if (value === "READY" || value === "COMPLETED") return "success";
  if (value === "PREPARING") return "warning";
  if (value === "NEW" || value === "ACCEPTED") return "info";
  return "neutral";
}

function KpiCard({
  label,
  value,
  icon,
  tone = "neutral",
  wide = false,
}: {
  label: string;
  value: string;
  icon: IconName;
  tone?: "neutral" | "primary" | "warning" | "success";
  wide?: boolean;
}) {
  const palette = useResolvedPalette();
  const iconColor =
    tone === "warning"
      ? palette.warning
      : tone === "success"
        ? palette.success
        : tone === "primary"
          ? palette.primary
          : palette.mutedForeground;
  return (
    <View className={`min-w-32 flex-1 gap-2 rounded-lg border border-border bg-surface p-4 shadow-sm ${wide ? "md:min-w-48" : ""}`}>
      <View className="flex-row items-center gap-2">
        <MaterialCommunityIcons name={icon} size={18} color={iconColor} />
        <Text className="text-caption text-muted-foreground" numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Text className="text-price font-bold tabular-nums text-foreground" numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

/**
 * Night Service dashboard. KPI stack, compact sales bars, low stock, live
 * kitchen tickets, recent orders and permission-gated quick actions.
 * Phone is one column; tablet splits analytics from operational lists.
 */
export function DashboardScreen() {
  const palette = useResolvedPalette();
  const { locale } = useLocale();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  const router = useRouter();
  const grants = useSessionStore((state) => state.user?.permissions ?? null);
  const { overview, sales, kitchen, online } = useDashboardScreenData();
  const data = overview.data;

  const kpis = useMemo(
    () => [
      {
        label: "Sales today",
        value: formatMoney(decimalToMinor(data?.totalSales ?? 0), locale),
        icon: "currency-inr" as IconName,
        tone: "primary" as const,
      },
      {
        label: "Orders",
        value: formatQuantity(data?.totalOrders ?? 0, locale),
        icon: "receipt-outline" as IconName,
        tone: "neutral" as const,
      },
      {
        label: "Pending",
        value: formatQuantity(data?.pending ?? 0, locale),
        icon: "clock-outline" as IconName,
        tone: "warning" as const,
      },
      {
        label: "Completed",
        value: formatQuantity(data?.completed ?? 0, locale),
        icon: "check-circle-outline" as IconName,
        tone: "success" as const,
      },
    ],
    [data, locale],
  );

  const chartData = useMemo(
    () =>
      (sales.data?.byDay ?? []).map((entry) => ({
        label: entry.day.length > 10 ? entry.day.slice(5) : entry.day,
        valueMinor: entry.valueMinor,
      })),
    [sales.data],
  );

  const activeTickets = useMemo(
    () =>
      (kitchen.data ?? [])
        .filter((ticket) => ticket.status?.toUpperCase() !== "COMPLETED")
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .slice(0, 5),
    [kitchen.data],
  );

  const lowStock = useMemo(() => (data?.lowStock ?? []).slice(0, 5), [data]);
  const recentOrders = useMemo(() => (data?.recent ?? []).slice(0, 5), [data]);
  const actions = useMemo(
    () => QUICK_ACTIONS.filter((action) => canUseScreen(grants, action.key)),
    [grants],
  );

  const isLoading = overview.isLoading;
  const isError = overview.isError;
  const refetch = () => {
    void overview.refetch();
    void sales.refetch();
    void kitchen.refetch();
  };

  return (
    <ScrollView
      className="flex-1 bg-background"
      style={{ paddingBottom: Math.max(insets.bottom, 8) }}
      contentContainerClassName="gap-4 p-4 md:p-6"
      refreshControl={
        <RefreshControl
          refreshing={overview.isFetching || sales.isFetching || kitchen.isFetching}
          onRefresh={refetch}
        />
      }
    >
      <View className="flex-row items-center justify-between gap-2">
        <View className="min-w-0 flex-1 gap-1">
          <Text className="text-section-title font-bold text-foreground">Dashboard</Text>
          <Text className="text-caption text-muted-foreground">Today · live floor and sales snapshot</Text>
        </View>
        <View className="flex-row items-center gap-2">
          <Badge label="Today" tone="primary" />
          {!online ? <Badge label="Offline" tone="danger" dot /> : null}
        </View>
      </View>

      {isError ? (
        <EmptyState
          title="Couldn't load the dashboard"
          description={`${friendlyApiMessage(overview.error)} Check the server connection and your reports.view grant.`}
          icon={<MaterialCommunityIcons name="wifi-off" size={32} color={palette.warning} />}
          tone="warning"
          actionLabel="Try again"
          onAction={refetch}
        />
      ) : null}

      {isLoading ? (
        <View className="gap-4" accessibilityRole="progressbar" accessibilityLabel="Loading dashboard">
          <View className="flex-row flex-wrap gap-3">
            {[0, 1, 2, 3].map((index) => (
              <View key={index} className="min-w-32 flex-1 gap-2 rounded-lg border border-border bg-surface p-4">
                <SkeletonLine width="60%" />
                <Skeleton width="70%" height={24} />
              </View>
            ))}
          </View>
          <Skeleton height={160} className="rounded-lg" />
          <SkeletonLine width="45%" />
          <SkeletonLine />
          <SkeletonLine width="80%" />
        </View>
      ) : !isError && data ? (
        <View className="flex-col gap-4 md:flex-row">
          <View className="flex-1 gap-4">
            <View className="flex-row flex-wrap gap-3">
              {kpis.map((card) => <KpiCard key={card.label} {...card} wide={isTablet} />)}
            </View>

            <View className="gap-2">
              <View className="flex-row items-center justify-between gap-2">
                <Text className="text-title font-bold text-foreground">Sales by day</Text>
                <Badge label={`${chartData.length} days`} tone="neutral" />
              </View>
              <SimpleBarChart
                data={chartData}
                formatValue={(minor) => formatMoney(minor, locale)}
                emptyLabel="No sales recorded today"
              />
            </View>
          </View>

          <View className="flex-1 gap-4">
            <View className="gap-2">
              <View className="flex-row items-center justify-between gap-2">
                <Text className="text-title font-bold text-foreground">Low stock</Text>
                <Badge label={`${data.lowStock.length} flagged`} tone={data.lowStock.length ? "warning" : "success"} />
              </View>
              <View className="gap-2 rounded-lg border border-border bg-surface p-4">
                {lowStock.length ? (
                  lowStock.map((item, index) => {
                    const ingredient = item.ingredient as { name?: string } | undefined;
                    return (
                      <View key={String(item.id ?? index)} className="min-h-12 flex-row items-center justify-between gap-3 border-b border-border py-2 last:border-b-0">
                        <Text className="min-w-0 flex-1 text-body text-foreground" numberOfLines={1}>
                          {ingredient?.name ?? String(item.name ?? "Ingredient")}
                        </Text>
                        <Text className="text-label font-bold tabular-nums text-warning">
                          {formatQuantity(Number(item.quantity ?? 0), locale)}
                        </Text>
                      </View>
                    );
                  })
                ) : (
                  <View className="flex-row items-center gap-2 py-3">
                    <MaterialCommunityIcons name="check-circle-outline" size={20} color={palette.success} />
                    <Text className="text-body text-muted-foreground">All ingredients above minimum stock.</Text>
                  </View>
                )}
              </View>
            </View>

            <View className="gap-2">
              <View className="flex-row items-center justify-between gap-2">
                <Text className="text-title font-bold text-foreground">Active kitchen tickets</Text>
                <Badge label={`${activeTickets.length} open`} tone={activeTickets.length ? "warning" : "neutral"} />
              </View>
              <View className="gap-2 rounded-lg border border-border bg-surface p-4">
                {activeTickets.length ? (
                  activeTickets.map((ticket) => (
                    <View key={ticket.id} className="min-h-12 flex-row items-center justify-between gap-3 border-b border-border py-2 last:border-b-0">
                      <View className="min-w-0 flex-1 gap-1">
                        <Text className="text-card-title font-bold text-foreground" numberOfLines={1}>
                          {ticket.order?.orderNumber ?? ticket.orderId}
                        </Text>
                        <Text className="text-caption text-muted-foreground" numberOfLines={1}>
                          {ticket.order?.table?.number ? `Table ${ticket.order.table.number} · ` : ""}
                          {ticket.station}
                        </Text>
                      </View>
                      <Badge label={ticket.status} tone={ticketTone(ticket.status)} dot />
                    </View>
                  ))
                ) : (
                  <View className="flex-row items-center gap-2 py-3">
                    <MaterialCommunityIcons name="check-circle-outline" size={20} color={palette.success} />
                    <Text className="text-body text-muted-foreground">No tickets waiting in the kitchen.</Text>
                  </View>
                )}
              </View>
            </View>

            <View className="gap-2">
              <Text className="text-title font-bold text-foreground">Recent orders</Text>
              <View className="gap-2 rounded-lg border border-border bg-surface p-4">
                {recentOrders.length ? (
                  recentOrders.map((order) => (
                    <View key={order.id} className="min-h-12 flex-row items-center justify-between gap-3 border-b border-border py-2 last:border-b-0">
                      <View className="min-w-0 flex-1 gap-1">
                        <Text className="text-card-title font-bold text-foreground" numberOfLines={1}>
                          {order.orderNumber}
                        </Text>
                        <Text className="text-caption text-muted-foreground" numberOfLines={1}>
                          {order.table?.number ? `Table ${order.table.number} · ` : ""}
                          {formatDateTime(order.createdAt, locale)}
                        </Text>
                      </View>
                      <View className="min-w-0 items-end gap-1">
                        <Text className="text-label font-bold tabular-nums text-foreground">
                          {formatMoney(decimalToMinor(order.total), locale)}
                        </Text>
                        <Badge label={order.status} tone={ticketTone(order.status)} />
                      </View>
                    </View>
                  ))
                ) : (
                  <Text className="py-3 text-body text-muted-foreground">No orders recorded today yet.</Text>
                )}
              </View>
            </View>

            {actions.length ? (
              <View className="gap-2">
                <Text className="text-title font-bold text-foreground">Quick actions</Text>
                <View className="flex-row flex-wrap gap-2">
                  {actions.map((action) => (
                    <View key={action.key} className="min-w-32 flex-1">
                      <Button
                        label={action.label}
                        variant="secondary"
                        size="sm"
                        block
                        onPress={() => router.push(action.href as never)}
                        iconLeft={<MaterialCommunityIcons name={action.icon} size={18} color={palette.foreground} />}
                      />
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
          </View>
        </View>
      ) : null}

      {!online && !isLoading && !isError ? (
        <Text className="pb-2 text-caption text-muted-foreground">
          You are offline. Showing the last synced snapshot; new sales will sync when the connection returns.
        </Text>
      ) : null}
      <View className="h-8" />
    </ScrollView>
  );
}
