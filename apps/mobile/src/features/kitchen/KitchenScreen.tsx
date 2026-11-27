import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { FlashListProps } from "@shopify/flash-list";
import { useCallback, useMemo, useState, type ReactElement } from "react";
import { RefreshControl, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Badge,
  BottomSheet,
  Button,
  EmptyState,
  PressableScale,
  Skeleton,
  SkeletonLine,
  StyledFlashList,
  Tabs,
  type BadgeTone,
} from "@/components/design-system";
import type { KitchenTicket } from "@/hooks/useApiQueries";
import { friendlyApiMessage } from "@/lib/api/errors";
import { formatQuantity } from "@/lib/money";
import { useLocale } from "@/providers/LocaleProvider";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import {
  ACTION_LABELS,
  NEXT_STATUS,
  elapsedMinutes,
  normalizedStatus,
  stationLabel,
  ticketEmphasis,
  useKitchenScreenData,
} from "./hooks";

const STATUS_TONE: Record<string, BadgeTone> = {
  NEW: "info",
  ACCEPTED: "info",
  PREPARING: "warning",
  READY: "success",
  COMPLETED: "success",
};

const EMPHASIS_BORDER = {
  normal: "border-border",
  delayed: "border-warning",
  critical: "border-danger",
} as const;

const EMPHASIS_TEXT = {
  normal: "text-muted-foreground",
  delayed: "text-warning",
  critical: "text-danger",
} as const;

/** StyledFlashList is remapped at runtime; keep a typed generic surface here. */
const TicketList = StyledFlashList as <T>(
  props: FlashListProps<T> & {
    className?: string;
    contentContainerClassName?: string;
    columnWrapperClassName?: string;
  },
) => ReactElement | null;

/** Kitchen board with elapsed timers, station filter and one large next action. */
export function KitchenScreen() {
  const palette = useResolvedPalette();
  const { locale } = useLocale();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  const {
    canAdvance,
    online,
    station,
    setStation,
    stationOptions,
    now,
    tickets,
    busyIds,
    advance,
  } = useKitchenScreenData();
  const [selected, setSelected] = useState<KitchenTicket | null>(null);

  const rows = useMemo(() => tickets.data ?? [], [tickets.data]);
  const renderItem = useCallback(
    ({ item }: { item: KitchenTicket }) => {
      const minutes = elapsedMinutes(item.createdAt, now);
      const emphasis = ticketEmphasis(minutes);
      const next = NEXT_STATUS[normalizedStatus(item.status)];
      const busy = busyIds.includes(item.id);
      return (
        <View className={`mb-3 gap-3 rounded-lg border bg-surface p-4 shadow-sm ${EMPHASIS_BORDER[emphasis]}`}>
          <PressableScale
            onPress={() => setSelected(item)}
            accessibilityRole="button"
            accessibilityLabel={`Order ${item.order?.orderNumber ?? item.orderId}, ${item.status}, ${minutes} minutes old. Open ticket details`}
            className="w-full gap-2"
            contentClassName="flex-row items-start justify-between gap-3"
            haptic="selection"
          >
            <View className="min-w-0 flex-1 gap-1">
              <Text className="text-card-title font-bold text-foreground" numberOfLines={1}>
                {item.order?.orderNumber ?? item.orderId}
              </Text>
              <Text className="text-caption text-muted-foreground" numberOfLines={1}>
                {item.order?.table?.number ? `Table ${item.order.table.number} · ` : ""}
                {stationLabel(item.station)}
              </Text>
            </View>
            <View className="min-w-0 items-end gap-1">
              <Badge label={item.status} tone={STATUS_TONE[normalizedStatus(item.status)] ?? "neutral"} dot />
              <View className="flex-row items-center gap-1">
                <MaterialCommunityIcons
                  name="clock-outline"
                  size={14}
                  color={emphasis === "critical" ? palette.danger : emphasis === "delayed" ? palette.warning : palette.mutedForeground}
                />
                <Text className={`text-caption font-semibold tabular-nums ${EMPHASIS_TEXT[emphasis]}`}>
                  {minutes} min
                </Text>
              </View>
            </View>
          </PressableScale>

          <View className="gap-1">
            {(item.order?.items ?? []).slice(0, 4).map((line, index) => {
              const menuItem = line.menuItem as { name?: string } | undefined;
              return (
                <Text key={String(line.id ?? index)} className="text-body text-foreground" numberOfLines={1}>
                  {formatQuantity(Number(line.quantity ?? 0), locale)} × {menuItem?.name ?? "Item"}
                </Text>
              );
            })}
          </View>

          {emphasis !== "normal" ? (
            <View className="flex-row items-center gap-2">
              <MaterialCommunityIcons
                name="alert-outline"
                size={16}
                color={emphasis === "critical" ? palette.danger : palette.warning}
              />
              <Text className={`text-caption font-semibold ${EMPHASIS_TEXT[emphasis]}`}>
                {emphasis === "critical" ? "Overdue — prioritise this ticket" : "Delayed — check on this ticket"}
              </Text>
            </View>
          ) : null}

          {next ? (
            <Button
              label={ACTION_LABELS[next] ?? next}
              variant={next === "COMPLETED" ? "secondary" : "primary"}
              size="lg"
              block
              disabled={!canAdvance}
              loading={busy}
              onPress={() => void advance(item)}
            />
          ) : null}
        </View>
      );
    },
    [advance, busyIds, canAdvance, locale, now, palette.danger, palette.mutedForeground, palette.warning],
  );

  const selectedMinutes = selected ? elapsedMinutes(selected.createdAt, now) : 0;

  return (
    <View className="flex-1 bg-background" style={{ paddingBottom: Math.max(insets.bottom, 8) }}>
      <TicketList<KitchenTicket>
        data={rows}
        keyExtractor={(ticket: KitchenTicket) => ticket.id}
        renderItem={renderItem}
        numColumns={isTablet ? 2 : 1}
        columnWrapperClassName="gap-3"
        contentContainerClassName="flex-grow px-4 pt-4 md:px-6"
        refreshControl={<RefreshControl refreshing={tickets.isFetching} onRefresh={() => void tickets.refetch()} />}
        ListHeaderComponent={
          <View className="mb-3 gap-3">
            <View className="flex-row items-center justify-between gap-2">
              <View className="min-w-0 flex-1 gap-1">
                <Text className="text-section-title font-bold text-foreground">Kitchen</Text>
                <Text className="text-caption text-muted-foreground">Tickets by station · oldest first</Text>
              </View>
              {!online ? <Badge label="Offline" tone="danger" dot /> : null}
            </View>
            <Tabs options={stationOptions} value={station} onChange={setStation} label="Kitchen station filter" />
            {!canAdvance ? (
              <View className="flex-row items-center gap-2 rounded-lg border border-border bg-surface p-3">
                <MaterialCommunityIcons name="lock-outline" size={18} color={palette.mutedForeground} />
                <Text className="flex-1 text-caption text-muted-foreground">
                  Your role can view tickets but needs kitchen.update to advance them.
                </Text>
              </View>
            ) : null}
            <Text className="text-caption text-muted-foreground">
              Audio alerts are NOT VERIFIED in this build; check the board for updates.
            </Text>
            {tickets.isLoading ? (
              <View className="gap-3" accessibilityRole="progressbar" accessibilityLabel="Loading kitchen tickets">
                {[0, 1, 2].map((index) => (
                  <View key={index} className="gap-2 rounded-lg border border-border bg-surface p-4">
                    <SkeletonLine width="55%" />
                    <Skeleton height={40} className="rounded-xl" />
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          tickets.isLoading ? null : tickets.isError ? (
            <EmptyState
              title="Couldn't load tickets"
              description={`${friendlyApiMessage(tickets.error)} Check the server connection and your kitchen.view grant.`}
              icon={<MaterialCommunityIcons name="wifi-off" size={32} color={palette.warning} />}
              tone="warning"
              actionLabel="Try again"
              onAction={() => void tickets.refetch()}
            />
          ) : (
            <EmptyState
              title="No tickets in this station"
              description="New kitchen tickets appear here as soon as an order is placed."
              icon={<MaterialCommunityIcons name="chef-hat" size={32} color={palette.mutedForeground} />}
              actionLabel="Refresh"
              onAction={() => void tickets.refetch()}
            />
          )
        }
      />

      <BottomSheet
        visible={selected !== null}
        onClose={() => setSelected(null)}
        title={selected ? `Order ${selected.order?.orderNumber ?? selected.orderId}` : "Ticket"}
        snapPoints={["65%"]}
        accessibilityLabel="Kitchen ticket details"
      >
        {selected ? (
          <ScrollView contentContainerClassName="gap-3">
            <View className="flex-row items-center justify-between gap-2">
              <Text className="text-body text-muted-foreground">Station</Text>
              <Text className="text-label font-bold text-foreground">{stationLabel(selected.station)}</Text>
            </View>
            <View className="flex-row items-center justify-between gap-2">
              <Text className="text-body text-muted-foreground">Status</Text>
              <Badge label={selected.status} tone={STATUS_TONE[normalizedStatus(selected.status)] ?? "neutral"} dot />
            </View>
            <View className="flex-row items-center justify-between gap-2">
              <Text className="text-body text-muted-foreground">Elapsed</Text>
              <Text className={`text-label font-bold tabular-nums ${EMPHASIS_TEXT[ticketEmphasis(selectedMinutes)]}`}>
                {selectedMinutes} min
              </Text>
            </View>
            <View className="h-px bg-border" />
            <Text className="text-label font-semibold text-foreground">Items</Text>
            {(selected.order?.items ?? []).map((line, index) => {
              const menuItem = line.menuItem as { name?: string } | undefined;
              return (
                <View key={String(line.id ?? index)} className="flex-row items-center justify-between gap-3">
                  <Text className="min-w-0 flex-1 text-body text-foreground" numberOfLines={2}>
                    {formatQuantity(Number(line.quantity ?? 0), locale)} × {menuItem?.name ?? "Item"}
                  </Text>
                </View>
              );
            })}
            {NEXT_STATUS[normalizedStatus(selected.status)] && canAdvance ? (
              <Button
                label={ACTION_LABELS[NEXT_STATUS[normalizedStatus(selected.status)] ?? ""] ?? "Advance"}
                variant="primary"
                size="lg"
                block
                onPress={() => void advance(selected)}
              />
            ) : null}
          </ScrollView>
        ) : null}
      </BottomSheet>
    </View>
  );
}
