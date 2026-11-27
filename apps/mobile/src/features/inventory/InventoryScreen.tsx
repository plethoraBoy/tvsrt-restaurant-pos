import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { FlashListProps } from "@shopify/flash-list";
import { useCallback, useMemo, useState, type ReactElement } from "react";
import { RefreshControl, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AppInput,
  Badge,
  BottomSheet,
  Button,
  EmptyState,
  PressableScale,
  SkeletonRow,
  StyledFlashList,
  Tabs,
  type BadgeTone,
} from "@/components/design-system";
import { friendlyApiMessage } from "@/lib/api/errors";
import { formatQuantity } from "@/lib/money";
import { useLocale } from "@/providers/LocaleProvider";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import type { StockRow } from "@/features/products/stock";
import { type AdjustmentNotice, type ExpiringBatch, useInventoryScreenData } from "./hooks";

type Tab = "stock" | "expiry";

const EMPHASIS_TONE: Record<ExpiringBatch["expiryStatus"], BadgeTone> = {
  expired: "danger",
  today: "warning",
  soon: "info",
};

const NOTICE_COLOR = {
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
} as const;

/** StyledFlashList is remapped at runtime; keep a typed generic surface here. */
const InventoryList = StyledFlashList as <T>(
  props: FlashListProps<T> & {
    className?: string;
    contentContainerClassName?: string;
    columnWrapperClassName?: string;
  },
) => ReactElement | null;

/** Ingredient stock, expiring batches and manual adjustment with reason. */
export function InventoryScreen() {
  const palette = useResolvedPalette();
  const { locale } = useLocale();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  const [tab, setTab] = useState<Tab>("stock");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [ingredientId, setIngredientId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<AdjustmentNotice | null>(null);

  const { canManage, online, stock, batches, submitAdjustment, adjustPending } = useInventoryScreenData();
  const rows = useMemo(() => stock.data ?? [], [stock.data]);
  const batchRows = useMemo(() => batches.data ?? [], [batches.data]);
  const selected = useMemo(
    () => rows.find((row) => row.ingredientId === ingredientId) ?? null,
    [ingredientId, rows],
  );
  const lowStock = useMemo(() => rows.filter((row) => row.lowStock), [rows]);

  const openAdjust = useCallback((row?: StockRow) => {
    setIngredientId(row?.ingredientId ?? "");
    setQuantity("");
    setReason("");
    setNotice(null);
    setSheetOpen(true);
  }, []);

  const submit = useCallback(async () => {
    if (!ingredientId) {
      setNotice({ tone: "danger", message: "Choose an ingredient first." });
      return;
    }
    const result = await submitAdjustment({ ingredientId, quantity, reason });
    setNotice(result);
    if (result.tone !== "danger") {
      setQuantity("");
      setReason("");
    }
  }, [ingredientId, quantity, reason, submitAdjustment]);

  const renderStock = useCallback(
    ({ item }: { item: StockRow }) => (
      <PressableScale
        onPress={() => openAdjust(item)}
        accessibilityRole="button"
        accessibilityLabel={`${item.name}, ${formatQuantity(item.quantity, locale)} ${item.unit ?? ""}${item.lowStock ? ", low stock" : ""}`}
        className="min-h-12 w-full gap-2 rounded-lg border border-border bg-surface p-3 shadow-sm active:bg-muted"
      >
        <View className="flex-row items-center justify-between gap-3">
          <Text className="min-w-0 flex-1 text-card-title font-bold text-foreground" numberOfLines={1}>
            {item.name}
          </Text>
          <Badge label={item.lowStock ? "Low stock" : "In stock"} tone={item.lowStock ? "danger" : "success"} dot />
        </View>
        <View className="flex-row items-center justify-between gap-3">
          <Text className="text-caption text-muted-foreground">
            Min {formatQuantity(item.minStock, locale)} {item.unit ?? ""}
          </Text>
          <Text className="text-label font-bold tabular-nums text-foreground">
            {formatQuantity(item.quantity, locale)} {item.unit ?? ""}
          </Text>
        </View>
      </PressableScale>
    ),
    [locale, openAdjust],
  );

  const renderBatch = useCallback(
    ({ item }: { item: ExpiringBatch }) => (
      <View className="min-h-12 w-full gap-2 rounded-lg border border-border bg-surface p-3">
        <View className="flex-row items-center justify-between gap-3">
          <Text className="min-w-0 flex-1 text-card-title font-bold text-foreground" numberOfLines={1}>
            {item.ingredient?.name ?? item.ingredientId}
          </Text>
          <Badge label={item.expiryStatus} tone={EMPHASIS_TONE[item.expiryStatus]} dot />
        </View>
        <View className="flex-row items-center justify-between gap-3">
          <Text className="text-caption text-muted-foreground" numberOfLines={1}>
            Batch {item.batchCode} · expires {item.expiryDate.slice(0, 10)}
          </Text>
          <Text className="text-label font-bold tabular-nums text-foreground">
            {formatQuantity(Number(item.quantity ?? 0), locale)} {item.ingredient?.unit ?? ""}
          </Text>
        </View>
        <Text className="text-caption text-muted-foreground">{item.daysUntilExpiry} days until expiry</Text>
      </View>
    ),
    [locale],
  );

  const stockOrBatches = tab === "stock" ? stock : batches;

  return (
    <View className="flex-1 bg-background" style={{ paddingBottom: Math.max(insets.bottom, 8) }}>
      <InventoryList<StockRow | ExpiringBatch>
        data={tab === "stock" ? rows : batchRows}
        keyExtractor={(item: StockRow | ExpiringBatch) => item.id}
        renderItem={(info) =>
          tab === "stock"
            ? renderStock(info as unknown as { item: StockRow })
            : renderBatch(info as unknown as { item: ExpiringBatch })
        }
        numColumns={isTablet ? 2 : 1}
        columnWrapperClassName="gap-3"
        contentContainerClassName="flex-grow px-4 pt-4 md:px-6"
        refreshControl={
          <RefreshControl
            refreshing={stock.isFetching || batches.isFetching}
            onRefresh={() => {
              void stock.refetch();
              void batches.refetch();
            }}
          />
        }
        ListHeaderComponent={
          <View className="mb-3 gap-3">
            <View className="flex-row items-center justify-between gap-2">
              <View className="min-w-0 flex-1 gap-1">
                <Text className="text-section-title font-bold text-foreground">Inventory</Text>
                <Text className="text-caption text-muted-foreground">Ingredient levels and expiry batches</Text>
              </View>
              <View className="flex-row items-center gap-2">
                {lowStock.length ? <Badge label={`${lowStock.length} low`} tone="warning" dot /> : null}
                {!online ? <Badge label="Offline" tone="danger" dot /> : null}
              </View>
            </View>
            <Tabs
              options={[
                { key: "stock", label: "Stock" },
                { key: "expiry", label: "Expiry" },
              ]}
              value={tab}
              onChange={setTab}
              label="Inventory sections"
            />
            {canManage ? (
              <Button
                label="Adjust stock"
                variant="primary"
                size="sm"
                onPress={() => openAdjust()}
                iconLeft={<MaterialCommunityIcons name="plus-minus" size={18} color={palette.primaryForeground} />}
              />
            ) : (
              <View className="flex-row items-center gap-2 rounded-lg border border-border bg-surface p-3">
                <MaterialCommunityIcons name="lock-outline" size={18} color={palette.mutedForeground} />
                <Text className="flex-1 text-caption text-muted-foreground">
                  Your role can view stock but needs inventory.manage to adjust it.
                </Text>
              </View>
            )}
            {stockOrBatches.isLoading ? (
              <View className="gap-2" accessibilityRole="progressbar" accessibilityLabel="Loading inventory">
                <SkeletonRow />
                <SkeletonRow />
                <SkeletonRow />
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          stockOrBatches.isLoading ? null : stockOrBatches.isError ? (
            <EmptyState
              title="Couldn't load inventory"
              description={`${friendlyApiMessage(stockOrBatches.error)} Check the server connection and your inventory.view grant.`}
              icon={<MaterialCommunityIcons name="wifi-off" size={32} color={palette.warning} />}
              tone="warning"
              actionLabel="Try again"
              onAction={() => stockOrBatches.refetch()}
            />
          ) : (
            <EmptyState
              title={tab === "stock" ? "No stock records" : "No expiring batches"}
              description={
                tab === "stock"
                  ? "Ingredient levels appear here once stock is recorded."
                  : "Batches expiring in the next seven days appear here."
              }
              icon={
                <MaterialCommunityIcons
                  name={tab === "stock" ? "package-variant-closed" : "calendar-alert"}
                  size={32}
                  color={palette.mutedForeground}
                />
              }
              actionLabel="Refresh"
              onAction={() => stockOrBatches.refetch()}
            />
          )
        }
      />

      <BottomSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Adjust stock"
        snapPoints={["85%"]}
        accessibilityLabel="Manual stock adjustment"
      >
        <ScrollView contentContainerClassName="gap-3" keyboardShouldPersistTaps="handled">
          <View className="gap-2">
            <Text className="text-label font-semibold text-foreground">Ingredient</Text>
            <ScrollView className="max-h-48" contentContainerClassName="gap-2">
              {rows.map((row) => {
                const active = row.ingredientId === ingredientId;
                return (
                  <PressableScale
                    key={row.id}
                    onPress={() => setIngredientId(row.ingredientId)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`${row.name}, ${formatQuantity(row.quantity, locale)} ${row.unit ?? ""}`}
                    className="min-h-12 w-full flex-row items-center justify-between gap-3 rounded-lg border border-border bg-surface px-3"
                  >
                    <Text className="min-w-0 flex-1 text-body text-foreground" numberOfLines={1}>
                      {row.name}
                    </Text>
                    <MaterialCommunityIcons
                      name={active ? "radiobox-marked" : "radiobox-blank"}
                      size={20}
                      color={active ? palette.primary : palette.mutedForeground}
                    />
                  </PressableScale>
                );
              })}
            </ScrollView>
            {selected ? (
              <Text className="text-caption text-muted-foreground">
                Current stock: {formatQuantity(selected.quantity, locale)} {selected.unit ?? ""}
              </Text>
            ) : null}
          </View>

          <AppInput
            label="Adjustment quantity"
            value={quantity}
            onChangeText={setQuantity}
            placeholder="e.g. -2 or 5"
            keyboardType="numeric"
            helperText="Use a negative number to reduce stock."
          />
          <AppInput
            label="Reason"
            value={reason}
            onChangeText={setReason}
            placeholder="e.g. stock count correction"
            multiline
          />
          {notice ? (
            <View className="flex-row items-center gap-2 rounded-lg border border-border bg-surface p-3">
              <MaterialCommunityIcons
                name={notice.tone === "success" ? "check-circle-outline" : "alert-circle-outline"}
                size={18}
                color={notice.tone === "danger" ? palette.danger : notice.tone === "warning" ? palette.warning : palette.success}
              />
              <Text className={`flex-1 text-caption ${NOTICE_COLOR[notice.tone]}`} numberOfLines={3}>
                {notice.message}
              </Text>
            </View>
          ) : null}
          <Button label="Save adjustment" variant="primary" loading={adjustPending} onPress={() => void submit()} />
          <Button label="Cancel" variant="ghost" onPress={() => setSheetOpen(false)} />
        </ScrollView>
      </BottomSheet>
    </View>
  );
}
