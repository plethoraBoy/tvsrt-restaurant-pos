import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { FlashListProps } from "@shopify/flash-list";
import { TABLE_STATUSES, type DiningTable, type TableStatus } from "@restaurant-pos/types";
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
  StyledFlashList,
  Tabs,
  type BadgeTone,
} from "@/components/design-system";
import { friendlyApiMessage } from "@/lib/api/errors";
import { formatQuantity } from "@/lib/money";
import { useLocale } from "@/providers/LocaleProvider";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import { useTablesScreenData } from "./hooks";

const STATUS_LABEL: Record<TableStatus, string> = {
  AVAILABLE: "Available",
  OCCUPIED: "Occupied",
  RESERVED: "Reserved",
  CLEANING: "Cleaning",
};

const STATUS_TONE: Record<TableStatus, BadgeTone> = {
  AVAILABLE: "success",
  OCCUPIED: "danger",
  RESERVED: "warning",
  CLEANING: "info",
};

const STATUS_STRIPE: Record<TableStatus, string> = {
  AVAILABLE: "bg-success",
  OCCUPIED: "bg-danger",
  RESERVED: "bg-warning",
  CLEANING: "bg-info",
};

const CLOSED_ORDER_STATUSES = new Set(["COMPLETED", "CANCELLED", "REFUNDED"]);

interface FloorSection {
  id: string;
  name: string;
  tables: DiningTable[];
}

type SheetMode = "detail" | "transfer" | "link" | "merge" | null;

/** StyledFlashList is remapped at runtime; keep a typed generic surface here. */
const FloorList = StyledFlashList as <T>(
  props: FlashListProps<T> & { className?: string; contentContainerClassName?: string },
) => ReactElement | null;

/** Compact colour-coded floor map with status, transfer, link and merge sheets. */
export function TablesScreen() {
  const palette = useResolvedPalette();
  const { locale } = useLocale();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  const {
    canManage,
    online,
    floors,
    orders,
    allTables,
    pendingStatuses,
    actionError,
    setActionError,
    changeStatus,
    mergeTables,
    transferOrder,
    linkOrder,
  } = useTablesScreenData();

  const [floorId, setFloorId] = useState("ALL");
  const [sheet, setSheet] = useState<SheetMode>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mergeIds, setMergeIds] = useState<string[]>([]);

  const selected = useMemo(
    () => allTables.find((table) => table.id === selectedId) ?? null,
    [allTables, selectedId],
  );
  const effectiveStatus = (table: DiningTable): TableStatus => pendingStatuses[table.id] ?? table.status;

  const sections = useMemo<FloorSection[]>(
    () =>
      (floors.data ?? [])
        .filter((floor) => floorId === "ALL" || floor.id === floorId)
        .map((floor) => ({ id: floor.id, name: floor.name, tables: floor.tables ?? [] }))
        .filter((section) => section.tables.length > 0),
    [floors.data, floorId],
  );

  const floorOptions = useMemo(
    () => [
      { key: "ALL", label: "All floors" },
      ...(floors.data ?? []).map((floor) => ({ key: floor.id, label: floor.name })),
    ],
    [floors.data],
  );

  const activeOrder = useMemo(
    () =>
      (orders.data ?? []).find(
        (order) =>
          Boolean(selected) &&
          order.tableNumber === selected?.number &&
          !CLOSED_ORDER_STATUSES.has(order.status.toUpperCase()),
      ) ?? null,
    [orders.data, selected],
  );

  const unlinkedOrders = useMemo(
    () =>
      (orders.data ?? []).filter(
        (order) => !order.tableNumber && !CLOSED_ORDER_STATUSES.has(order.status.toUpperCase()),
      ),
    [orders.data],
  );

  const closeSheet = useCallback(() => {
    setSheet(null);
    setMergeIds([]);
  }, []);

  const openDetail = useCallback((table: DiningTable) => {
    setSelectedId(table.id);
    setSheet("detail");
  }, []);

  const toggleMerge = useCallback((id: string) => {
    setMergeIds((current) =>
      current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id],
    );
  }, []);

  const renderSection = useCallback(
    ({ item }: { item: FloorSection }) => (
      <View className="mb-4 gap-2">
        <View className="flex-row items-center justify-between gap-2">
          <Text className="text-title font-bold text-foreground" numberOfLines={1}>
            {item.name}
          </Text>
          <Badge label={`${item.tables.length} tables`} tone="neutral" />
        </View>
        <View className="flex-row flex-wrap gap-3">
          {item.tables.map((table) => {
            const status = pendingStatuses[table.id] ?? table.status;
            const queued = Boolean(pendingStatuses[table.id]);
            return (
              <PressableScale
                key={table.id}
                onPress={() => openDetail(table)}
                onLongPress={() => openDetail(table)}
                accessibilityRole="button"
                accessibilityLabel={`Table ${table.number}, ${STATUS_LABEL[status]}${queued ? ", pending sync" : ""}`}
                className={`min-h-24 w-full gap-2 overflow-hidden rounded-lg border border-border bg-surface p-3 shadow-sm active:bg-muted sm:w-40 ${isTablet ? "md:w-48" : ""}`}
              >
                <View className={`h-1 w-full rounded-full ${STATUS_STRIPE[status]}`} />
                <View className="flex-row items-center justify-between gap-2">
                  <Text className="text-card-title font-bold text-foreground" numberOfLines={1}>
                    Table {table.number}
                  </Text>
                  <MaterialCommunityIcons name="table-furniture" size={18} color={palette.mutedForeground} />
                </View>
                <View className="flex-row items-center justify-between gap-2">
                  <Text className="text-caption text-muted-foreground">
                    {formatQuantity(table.capacity, locale)} seats
                  </Text>
                  <Badge label={STATUS_LABEL[status]} tone={STATUS_TONE[status]} dot />
                </View>
                {queued ? <Badge label="Queued" tone="warning" dot /> : null}
              </PressableScale>
            );
          })}
        </View>
      </View>
    ),
    [isTablet, locale, openDetail, palette.mutedForeground, pendingStatuses],
  );

  return (
    <View className="flex-1 bg-background" style={{ paddingBottom: Math.max(insets.bottom, 8) }}>
      <FloorList<FloorSection>
        data={sections}
        keyExtractor={(section: FloorSection) => section.id}
        renderItem={renderSection}
        contentContainerClassName="flex-grow px-4 pt-4 md:px-6"
        refreshControl={<RefreshControl refreshing={floors.isFetching} onRefresh={() => void floors.refetch()} />}
        ListHeaderComponent={
          <View className="mb-4 gap-3">
            <View className="flex-row items-center justify-between gap-2">
              <View className="min-w-0 flex-1 gap-1">
                <Text className="text-section-title font-bold text-foreground">Tables</Text>
                <Text className="text-caption text-muted-foreground">Floor map · press a table for actions</Text>
              </View>
              <View className="flex-row items-center gap-2">
                <Badge label={`${allTables.length} tables`} tone="neutral" />
                {!online ? <Badge label="Offline" tone="danger" dot /> : null}
              </View>
            </View>

            <View className="flex-row flex-wrap gap-x-4 gap-y-2 rounded-lg border border-border bg-surface p-3">
              {(TABLE_STATUSES as readonly TableStatus[]).map((status) => (
                <View key={status} className="flex-row items-center gap-2">
                  <View className={`h-2 w-2 rounded-full ${STATUS_STRIPE[status]}`} />
                  <Text className="text-caption text-muted-foreground">{STATUS_LABEL[status]}</Text>
                </View>
              ))}
            </View>

            <Tabs options={floorOptions} value={floorId} onChange={setFloorId} label="Floor selector" />

            {!canManage ? (
              <View className="flex-row items-center gap-2 rounded-lg border border-border bg-surface p-3">
                <MaterialCommunityIcons name="lock-outline" size={18} color={palette.mutedForeground} />
                <Text className="flex-1 text-caption text-muted-foreground">
                  Your role can view tables but needs tables.manage to change them.
                </Text>
              </View>
            ) : null}

            {actionError ? (
              <View className="flex-row items-center gap-2 rounded-lg border border-danger bg-surface p-3">
                <MaterialCommunityIcons name="alert-circle-outline" size={18} color={palette.danger} />
                <Text className="flex-1 text-caption text-danger" numberOfLines={2}>
                  {actionError}
                </Text>
                <PressableScale
                  onPress={() => setActionError(null)}
                  haptic="selection"
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss error"
                  className="min-h-12 min-w-12 items-center justify-center rounded-xl"
                >
                  <MaterialCommunityIcons name="close" size={18} color={palette.mutedForeground} />
                </PressableScale>
              </View>
            ) : null}

            {floors.isLoading ? (
              <View className="flex-row flex-wrap gap-3" accessibilityRole="progressbar" accessibilityLabel="Loading tables">
                {[0, 1, 2, 3, 4, 5].map((index) => (
                  <View key={index} className="w-full gap-2 rounded-lg border border-border bg-surface p-3 sm:w-40">
                    <Skeleton width="60%" height={18} />
                    <Skeleton width="80%" height={12} />
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          floors.isLoading ? null : floors.isError ? (
            <EmptyState
              title="Couldn't load tables"
              description={`${friendlyApiMessage(floors.error)} Check the server connection and your tables.view grant.`}
              icon={<MaterialCommunityIcons name="wifi-off" size={32} color={palette.warning} />}
              tone="warning"
              actionLabel="Try again"
              onAction={() => void floors.refetch()}
            />
          ) : (
            <EmptyState
              title="No tables on this floor"
              description="Add floors and tables on the desktop app to see the floor map here."
              icon={<MaterialCommunityIcons name="table-furniture" size={32} color={palette.mutedForeground} />}
              actionLabel="Refresh"
              onAction={() => void floors.refetch()}
            />
          )
        }
      />

      <BottomSheet
        visible={sheet === "detail"}
        onClose={closeSheet}
        title={selected ? `Table ${selected.number}` : "Table"}
        snapPoints={["60%"]}
        accessibilityLabel="Table actions"
      >
        {selected ? (
          <View className="gap-3">
            <View className="flex-row items-center justify-between gap-2 rounded-lg border border-border bg-surface p-3">
              <Text className="text-body text-muted-foreground">Capacity</Text>
              <Text className="text-label font-bold tabular-nums text-foreground">
                {formatQuantity(selected.capacity, locale)} seats
              </Text>
            </View>
            <View className="flex-row items-center justify-between gap-2">
              <Text className="text-body text-muted-foreground">Current status</Text>
              <Badge label={STATUS_LABEL[effectiveStatus(selected)]} tone={STATUS_TONE[effectiveStatus(selected)]} dot />
            </View>
            {pendingStatuses[selected.id] ? <Badge label="Change queued for sync" tone="warning" dot /> : null}

            {canManage ? (
              <View className="gap-2">
                <Text className="text-label font-semibold text-foreground">Change status</Text>
                <View className="flex-row flex-wrap gap-2">
                  {(TABLE_STATUSES as readonly TableStatus[])
                    .filter((status) => status !== effectiveStatus(selected))
                    .map((status) => (
                      <View key={status} className="min-w-28 flex-1">
                        <Button
                          label={STATUS_LABEL[status]}
                          variant="secondary"
                          size="sm"
                          block
                          onPress={() => void changeStatus(selected.id, status)}
                        />
                      </View>
                    ))}
                </View>
                <View className="h-px bg-border" />
                <Button
                  label="Transfer order"
                  variant="primary"
                  onPress={() => setSheet("transfer")}
                  disabled={!online}
                  iconLeft={<MaterialCommunityIcons name="arrow-right-bold" size={18} color={palette.primaryForeground} />}
                />
                <Button
                  label="Link an order"
                  variant="secondary"
                  onPress={() => setSheet("link")}
                  disabled={!online}
                  iconLeft={<MaterialCommunityIcons name="link-variant" size={18} color={palette.foreground} />}
                />
                <Button
                  label="Merge tables"
                  variant="secondary"
                  onPress={() => {
                    setMergeIds(selected ? [selected.id] : []);
                    setSheet("merge");
                  }}
                  disabled={!online}
                  iconLeft={<MaterialCommunityIcons name="table" size={18} color={palette.foreground} />}
                />
                {!online ? (
                  <Text className="text-caption text-warning">
                    Transfer, link and merge require a connection. Status changes can be queued offline.
                  </Text>
                ) : null}
              </View>
            ) : (
              <Text className="text-body text-muted-foreground">Ask an administrator for tables.manage to change this table.</Text>
            )}
          </View>
        ) : null}
      </BottomSheet>

      <BottomSheet
        visible={sheet === "transfer"}
        onClose={closeSheet}
        title="Transfer order"
        snapPoints={["70%"]}
        accessibilityLabel="Transfer order to another table"
      >
        {!activeOrder ? (
          <EmptyState
            title="No open order on this table"
            description="Transfer needs an active order linked to the selected table."
            icon={<MaterialCommunityIcons name="receipt-outline" size={32} color={palette.mutedForeground} />}
          />
        ) : !online ? (
          <EmptyState
            title="Transfer needs a connection"
            description="Reconnect to move this order to another table."
            icon={<MaterialCommunityIcons name="wifi-off" size={32} color={palette.warning} />}
            tone="warning"
          />
        ) : (
          <View className="gap-3">
            <Text className="text-body text-muted-foreground">
              From table {selected?.number} · order {activeOrder.orderNumber}
            </Text>
            <ScrollView className="flex-1" contentContainerClassName="gap-2">
              {allTables
                .filter((table) => table.id !== selected?.id)
                .map((table) => (
                  <Button
                    key={table.id}
                    label={`Table ${table.number} · ${STATUS_LABEL[effectiveStatus(table)]}`}
                    variant="secondary"
                    size="sm"
                    block
                    loading={transferOrder.isPending}
                    onPress={() => {
                      void transferOrder.mutate(
                        { orderId: activeOrder.id, tableId: table.id },
                        { onSuccess: closeSheet },
                      );
                    }}
                  />
                ))}
            </ScrollView>
            {transferOrder.isError ? (
              <Text className="text-caption text-danger">{friendlyApiMessage(transferOrder.error)}</Text>
            ) : null}
          </View>
        )}
      </BottomSheet>

      <BottomSheet
        visible={sheet === "link"}
        onClose={closeSheet}
        title="Link an order"
        snapPoints={["70%"]}
        accessibilityLabel="Link an unlinked order to a table"
      >
        {!unlinkedOrders.length ? (
          <EmptyState
            title="No unlinked orders"
            description="Only open orders without a table can be linked here."
            icon={<MaterialCommunityIcons name="link-off" size={32} color={palette.mutedForeground} />}
          />
        ) : !online ? (
          <EmptyState
            title="Linking needs a connection"
            description="Reconnect to link an order to a table."
            icon={<MaterialCommunityIcons name="wifi-off" size={32} color={palette.warning} />}
            tone="warning"
          />
        ) : (
          <View className="gap-3">
            <Text className="text-body text-muted-foreground">Link to table {selected?.number}</Text>
            <ScrollView className="flex-1" contentContainerClassName="gap-2">
              {unlinkedOrders.map((order) => (
                <Button
                  key={order.id}
                  label={`${order.orderNumber} · ${order.itemCount} items`}
                  variant="secondary"
                  size="sm"
                  block
                  loading={linkOrder.isPending}
                  onPress={() => {
                    void linkOrder.mutate(
                      { orderId: order.id, tableId: selected?.id ?? "" },
                      { onSuccess: closeSheet },
                    );
                  }}
                />
              ))}
            </ScrollView>
            {linkOrder.isError ? (
              <Text className="text-caption text-danger">{friendlyApiMessage(linkOrder.error)}</Text>
            ) : null}
          </View>
        )}
      </BottomSheet>

      <BottomSheet
        visible={sheet === "merge"}
        onClose={closeSheet}
        title="Merge tables"
        snapPoints={["75%"]}
        accessibilityLabel="Merge tables into one group"
      >
        <View className="gap-3">
          <Text className="text-caption text-muted-foreground">
            Select at least two tables. The first selected table becomes the primary table.
          </Text>
          <ScrollView className="flex-1" contentContainerClassName="gap-2">
            {allTables.map((table) => {
              const selectedForMerge = mergeIds.includes(table.id);
              return (
                <PressableScale
                  key={table.id}
                  onPress={() => toggleMerge(table.id)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selectedForMerge }}
                  accessibilityLabel={`Table ${table.number}`}
                  className="min-h-12 w-full flex-row items-center justify-between gap-3 rounded-lg border border-border bg-surface px-3"
                >
                  <Text className="text-body text-foreground" numberOfLines={1}>
                    Table {table.number} · {STATUS_LABEL[effectiveStatus(table)]}
                  </Text>
                  <MaterialCommunityIcons
                    name={selectedForMerge ? "checkbox-marked-circle" : "checkbox-blank-circle-outline"}
                    size={20}
                    color={selectedForMerge ? palette.primary : palette.mutedForeground}
                  />
                </PressableScale>
              );
            })}
          </ScrollView>
          {mergeTables.isError ? (
            <Text className="text-caption text-danger">{friendlyApiMessage(mergeTables.error)}</Text>
          ) : null}
          <Button
            label={`Merge ${mergeIds.length} tables`}
            variant="primary"
            loading={mergeTables.isPending}
            disabled={mergeIds.length < 2 || !online}
            onPress={() => {
              void mergeTables.mutate(
                { tableIds: mergeIds, primaryTableId: mergeIds[0] },
                { onSuccess: closeSheet },
              );
            }}
          />
        </View>
      </BottomSheet>
    </View>
  );
}
