import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useMemo, type ComponentProps, type ReactNode } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import {
  AppCard,
  Badge,
  EmptyState,
  Skeleton,
  SkeletonLine,
} from "@/components/design-system";
import { friendlyApiMessage } from "@/lib/api/errors";
import { barPercent, buildShiftSummary } from "@/lib/api/reports";
import { formatMoney, formatQuantity } from "@/lib/money";
import { useLocale } from "@/providers/LocaleProvider";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import { usePosDashboard, usePosSales } from "./hooks";
import { SimpleBarChart } from "./SimpleBarChart";

function SectionTitle({ children }: { children: string }) {
  return (
    <View className="gap-0.5">
      <Text className="text-title font-bold text-foreground">{children}</Text>
      <View className="h-px w-full bg-border" />
    </View>
  );
}

function SummaryRow({ label, value, bold = false }: { label: string; value: string; bold?: boolean }) {
  return (
    <View
      className="min-h-12 flex-row items-center justify-between gap-3"
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${label}: ${value}`}
    >
      <Text className={`min-w-0 flex-1 text-body ${bold ? "font-semibold text-foreground" : "text-muted-foreground"}`} numberOfLines={1}>
        {label}
      </Text>
      <Text className={`shrink-0 text-label tabular-nums ${bold ? "font-bold text-foreground" : "text-foreground"}`}>
        {value}
      </Text>
    </View>
  );
}

function ReportSkeleton() {
  return (
    <View className="gap-2 rounded-2xl border border-border bg-surface p-4">
      <SkeletonLine width="60%" />
      <Skeleton height={88} className="rounded-xl" />
    </View>
  );
}

/** Today's sales, top items and shift summary with View-based charts. */
export function ReportsScreenContent() {
  const palette = useResolvedPalette();
  const { locale } = useLocale();
  const dashboardQuery = usePosDashboard();
  const salesQuery = usePosSales();

  const dashboard = dashboardQuery.data;
  const sales = salesQuery.data;
  const shift = useMemo(
    () => (dashboard && sales ? buildShiftSummary(dashboard, sales) : null),
    [dashboard, sales],
  );
  const isLoading = dashboardQuery.isLoading || salesQuery.isLoading;
  const isError = dashboardQuery.isError || salesQuery.isError;
  const refetch = () => {
    void dashboardQuery.refetch();
    void salesQuery.refetch();
  };

  const cards = useMemo<
    { label: string; value: string; icon: ComponentProps<typeof MaterialCommunityIcons>["name"] }[]
  >(
    () => [
      { label: "Sales today", value: formatMoney(sales?.salesMinor ?? 0, locale), icon: "currency-inr" },
      { label: "Orders", value: String(sales?.orders ?? dashboard?.orders ?? 0), icon: "receipt-outline" },
      { label: "Avg order", value: formatMoney(sales?.averageMinor ?? 0, locale), icon: "chart-line" },
    ],
    [sales, dashboard, locale],
  );

  const topItemMax = sales?.topItems[0]?.revenueMinor ?? 0;
  const chart: ReactNode = (
    <SimpleBarChart
      data={(sales?.byDay ?? []).map((entry) => ({
        label: entry.day.length > 10 ? entry.day.slice(5, 10) : entry.day,
        valueMinor: entry.valueMinor,
      }))}
      formatValue={(minor) => formatMoney(minor, locale)}
      emptyLabel="No sales recorded today"
    />
  );
  const topItems: ReactNode = sales?.topItems.length ? (
    <AppCard className="gap-2">
      {sales.topItems.map((item, index) => (
        <View key={`${item.name}-${index}`} className="gap-1">
          <View className="min-h-12 flex-row items-center justify-between gap-2">
            <Text className="min-w-0 flex-1 text-body text-foreground" numberOfLines={1}>
              {item.name} · {formatQuantity(item.qty, locale)}
            </Text>
            <Text className="shrink-0 text-label font-semibold tabular-nums text-foreground">
              {formatMoney(item.revenueMinor, locale)}
            </Text>
          </View>
          <View className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <View
              className="h-full rounded-full bg-primary"
              style={{ width: `${barPercent(item.revenueMinor, topItemMax)}%` }}
            />
          </View>
        </View>
      ))}
    </AppCard>
  ) : (
    <EmptyState
      title="No items sold today"
      description="Sales appear here as soon as an order is paid."
      icon={<MaterialCommunityIcons name="package-variant-closed" size={40} color={palette.mutedForeground} />}
    />
  );

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="mx-auto w-full max-w-[1100px] gap-4 px-4 pb-8 pt-3 md:px-6"
      refreshControl={
        <RefreshControl refreshing={dashboardQuery.isFetching || salesQuery.isFetching} onRefresh={refetch} />
      }
      showsVerticalScrollIndicator={false}
    >
      <View className="flex-row items-center justify-between gap-2">
        <View className="min-w-0 flex-1 gap-0.5">
          <Text className="text-section font-extrabold text-foreground">Reports</Text>
          <Text className="text-caption text-muted-foreground">Today · sales, top items and shift summary</Text>
        </View>
        <Badge label="Today" tone="primary" />
      </View>

      {isError ? (
        <EmptyState
          title="Couldn't load reports"
          description={
            friendlyApiMessage(dashboardQuery.error ?? salesQuery.error) +
            " Check that the server is online and your role has reports.view."
          }
          icon={<MaterialCommunityIcons name="wifi-off" size={40} color={palette.warning} />}
          tone="warning"
          actionLabel="Try again"
          onAction={refetch}
        />
      ) : null}

      {isLoading ? (
        <View className="gap-3" accessibilityRole="progressbar" accessibilityLabel="Loading reports">
          <ReportSkeleton />
          <ReportSkeleton />
          <ReportSkeleton />
        </View>
      ) : !isError ? (
        <>
          <View className="flex-row flex-wrap gap-3">
            {cards.map((card) => (
              <View
                key={card.label}
                className="w-full gap-1 rounded-2xl border border-border bg-surface p-4 shadow-sm sm:w-auto sm:flex-1"
                accessibilityRole="summary"
                accessibilityLabel={`${card.label}: ${card.value}`}
              >
                <View className="min-h-12 flex-row items-center gap-2">
                  <MaterialCommunityIcons name={card.icon} size={18} color={palette.primary} />
                  <Text className="text-caption text-muted-foreground">{card.label}</Text>
                </View>
                <Text className="text-price font-bold tabular-nums text-foreground" numberOfLines={1}>
                  {card.value}
                </Text>
              </View>
            ))}
          </View>

          <View className="flex-col gap-4 lg:flex-row lg:items-start">
            <View className="min-w-0 flex-1 gap-2">
              <SectionTitle>Sales by day</SectionTitle>
              {chart}
            </View>
            <View className="min-w-0 flex-1 gap-2">
              <SectionTitle>Top items</SectionTitle>
              {topItems}
            </View>
          </View>

          {shift ? (
            <View className="gap-2">
              <SectionTitle>Shift summary</SectionTitle>
              <AppCard className="gap-1">
                <SummaryRow label="Net sales" value={formatMoney(shift.salesMinor, locale)} bold />
                <SummaryRow
                  label="Orders (done / pending / cancelled)"
                  value={`${shift.completed} / ${shift.pending} / ${shift.cancelled}`}
                />
                <View className="my-1 h-px bg-border" />
                {[
                  { label: "Cash", value: shift.cashMinor },
                  { label: "Card", value: shift.cardMinor },
                  { label: "UPI", value: shift.upiMinor },
                  { label: "Other", value: shift.otherMinor },
                ].map((row) => (
                  <SummaryRow key={row.label} label={row.label} value={formatMoney(row.value, locale)} />
                ))}
              </AppCard>
            </View>
          ) : null}
        </>
      ) : null}
    </ScrollView>
  );
}
