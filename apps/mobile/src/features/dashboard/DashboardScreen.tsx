import { MaterialCommunityIcons } from "@expo/vector-icons";
import { formatDateTime } from "@restaurant-pos/shared";
import { useRouter } from "expo-router";
import { useMemo, type ComponentProps, type ReactNode } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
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
import { useDashboardScreenData } from "./hooks";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];
type LedgerTone = "neutral" | "primary" | "warning" | "success";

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

function WorkPanel({ title, count, children }: { title: string; count?: string | number; children: ReactNode }) {
  return (
    <View className="gap-2 rounded-md border border-border bg-surface px-3 py-3 md:px-4">
      <View className="min-h-6 flex-row items-center justify-between gap-2">
        <Text className="text-eyebrow font-semibold uppercase text-primary" numberOfLines={1}>
          {title}
        </Text>
        {count !== undefined ? <Badge label={count} tone="neutral" /> : null}
      </View>
      {children}
    </View>
  );
}

function LedgerRow({
  label,
  value,
  icon,
  tone = "neutral",
}: {
  label: string;
  value: string;
  icon: IconName;
  tone?: LedgerTone;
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
    <View className="min-h-12 flex-row items-center justify-between gap-3 border-b border-border py-2 last:border-b-0">
      <View className="min-w-0 flex-1 flex-row items-center gap-2">
        <MaterialCommunityIcons name={icon} size={16} color={iconColor} />
        <Text className="min-w-0 flex-1 text-label text-foreground" numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Text className="shrink-0 text-total font-semibold tabular-nums text-foreground" numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

/** Service Deck dashboard: a shift ledger and exception queues, not a KPI-card wall. */
export function DashboardScreen() {
  const palette = useResolvedPalette();
  const { locale } = useLocale();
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
      contentContainerClassName="gap-3 p-3 md:p-4"
      refreshControl={
        <RefreshControl
          refreshing={overview.isFetching || sales.isFetching || kitchen.isFetching}
          onRefresh={refetch}
        />
      }
    >
      <View className="min-h-12 flex-row items-center justify-between gap-2 border-b border-border pb-3">
        <View className="min-w-0 flex-1 gap-0.5">
          <Text className="text-eyebrow font-semibold uppercase text-primary">Operations</Text>
          <Text className="text-section font-semibold text-foreground">Service overview</Text>
          <Text className="text-micro text-muted-foreground">Live floor, sales and exceptions</Text>
        </View>
        <View className="shrink-0 flex-row items-center gap-2">
          <Badge label="Today" tone="primary" />
          {!online ? <Badge label="Offline" tone="danger" dot /> : null}
        </View>
      </View>

      {isError ? (
        <WorkPanel title="Load error">
          <EmptyState
            title="Couldn't load the dashboard"
            description={`${friendlyApiMessage(overview.error)} Check the server connection and your reports.view grant.`}
            icon={<MaterialCommunityIcons name="wifi-off" size={28} color={palette.warning} />}
            tone="warning"
            actionLabel="Try again"
            onAction={refetch}
          />
        </WorkPanel>
      ) : null}

      {isLoading ? (
        <View className="gap-3" accessibilityRole="progressbar" accessibilityLabel="Loading dashboard">
          <WorkPanel title="Shift ledger">
            {[0, 1, 2, 3].map((index) => (
              <View key={index} className="min-h-12 flex-row items-center justify-between gap-3 border-b border-border py-2 last:border-b-0">
                <SkeletonLine width="45%" />
                <Skeleton width={72} height={16} />
              </View>
            ))}
          </WorkPanel>
          <WorkPanel title="Exceptions">
            <SkeletonLine width="60%" />
            <SkeletonLine width="80%" />
          </WorkPanel>
        </View>
      ) : !isError && data ? (
        <View className="flex-col gap-3 md:flex-row md:items-start">
          <View className="min-w-0 flex-1 gap-3">
            <WorkPanel title="Shift ledger" count={kpis.length}>
              {kpis.map((row) => <LedgerRow key={row.label} {...row} />)}
            </WorkPanel>

            <WorkPanel title="Recent orders" count={recentOrders.length}>
              {recentOrders.length ? (
                recentOrders.map((order) => (
                  <View key={order.id} className="min-h-12 flex-row items-center justify-between gap-3 border-b border-border py-2 last:border-b-0">
                    <View className="min-w-0 flex-1 gap-0.5">
                      <Text className="text-label font-semibold text-foreground" numberOfLines={1}>
                        {order.orderNumber}
                      </Text>
                      <Text className="text-micro text-muted-foreground" numberOfLines={1}>
                        {order.table?.number ? `Table ${order.table.number} · ` : ""}
                        {formatDateTime(order.createdAt, locale)}
                      </Text>
                    </View>
                    <View className="shrink-0 items-end gap-1">
                      <Text className="text-total font-semibold tabular-nums text-foreground">
                        {formatMoney(decimalToMinor(order.total), locale)}
                      </Text>
                      <Badge label={order.status} tone={ticketTone(order.status)} />
                    </View>
                  </View>
                ))
              ) : (
                <Text className="py-3 text-body text-muted-foreground">No orders recorded today yet.</Text>
              )}
            </WorkPanel>
          </View>

          <View className="min-w-0 flex-1 gap-3">
            <WorkPanel title="Needs attention" count={lowStock.length + activeTickets.length}>
              {lowStock.length ? (
                lowStock.map((item, index) => {
                  const ingredient = item.ingredient as { name?: string } | undefined;
                  return (
                    <View key={String(item.id ?? index)} className="min-h-12 flex-row items-center justify-between gap-3 border-b border-border py-2 last:border-b-0">
                      <Text className="min-w-0 flex-1 text-label text-foreground" numberOfLines={1}>
                        {ingredient?.name ?? String(item.name ?? "Ingredient")}
                      </Text>
                      <View className="shrink-0 flex-row items-center gap-2">
                        <MaterialCommunityIcons name="package-variant" size={14} color={palette.warning} />
                        <Text className="text-data font-semibold tabular-nums text-warning">
                          {formatQuantity(Number(item.quantity ?? 0), locale)}
                        </Text>
                      </View>
                    </View>
                  );
                })
              ) : (
                <View className="flex-row items-center gap-2 py-3">
                  <MaterialCommunityIcons name="check-circle-outline" size={16} color={palette.success} />
                  <Text className="text-body text-muted-foreground">All ingredients above minimum stock.</Text>
                </View>
              )}
              {activeTickets.length ? (
                activeTickets.map((ticket) => (
                  <View key={ticket.id} className="min-h-12 flex-row items-center justify-between gap-3 border-b border-border py-2 last:border-b-0">
                    <View className="min-w-0 flex-1 gap-0.5">
                      <Text className="text-label font-semibold text-foreground" numberOfLines={1}>
                        {ticket.order?.orderNumber ?? ticket.orderId}
                      </Text>
                      <Text className="text-micro text-muted-foreground" numberOfLines={1}>
                        {ticket.order?.table?.number ? `Table ${ticket.order.table.number} · ` : ""}
                        {ticket.station}
                      </Text>
                    </View>
                    <Badge label={ticket.status} tone={ticketTone(ticket.status)} dot />
                  </View>
                ))
              ) : (
                <View className="flex-row items-center gap-2 py-3">
                  <MaterialCommunityIcons name="check-circle-outline" size={16} color={palette.success} />
                  <Text className="text-body text-muted-foreground">No tickets waiting in the kitchen.</Text>
                </View>
              )}
            </WorkPanel>

            {actions.length ? (
              <WorkPanel title="Operations">
                <View className="flex-row flex-wrap gap-2">
                  {actions.map((action) => (
                    <View key={action.key} className="min-w-28 flex-1">
                      <Button
                        label={action.label}
                        variant="outline"
                        size="sm"
                        block
                        onPress={() => router.push(action.href as never)}
                        iconLeft={<MaterialCommunityIcons name={action.icon} size={16} color={palette.foreground} />}
                      />
                    </View>
                  ))}
                </View>
              </WorkPanel>
            ) : null}
          </View>
        </View>
      ) : null}

      {!online && !isLoading && !isError ? (
        <Text className="pb-2 text-micro text-muted-foreground">
          You are offline. Showing the last synced snapshot; new sales will sync when the connection returns.
        </Text>
      ) : null}
      <View className="h-4" />
    </ScrollView>
  );
}
