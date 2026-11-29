import { MaterialCommunityIcons } from "@expo/vector-icons";
import { FlashList, type ListRenderItem } from "@shopify/flash-list";
import { useCallback, useMemo, useState } from "react";
import { RefreshControl, Text, View } from "react-native";
import {
  Badge,
  EmptyState,
  SearchBar,
  Skeleton,
  Tabs,
} from "@/components/design-system";
import { friendlyApiMessage } from "@/lib/api/errors";
import { filterOrders, type PosOrderRow } from "@/lib/api/orders";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import { OrderDetailSheet } from "./OrderDetailSheet";
import { OrderRow } from "./OrderRow";
import { ORDER_FILTERS, usePosOrders } from "./hooks";

/** Placeholder that mirrors the three-line shape of OrderRow. */
function OrderSkeleton() {
  return (
    <View className="min-h-16 gap-2 border-b border-border py-3">
      <View className="flex-row justify-between gap-3">
        <Skeleton width="42%" height={16} />
        <Skeleton width={76} height={20} />
      </View>
      <Skeleton width="58%" height={12} />
      <Skeleton width="35%" height={12} />
    </View>
  );
}

/** Orders history with server + local filters, virtualized rows and refunds. */
export function OrdersScreenContent() {
  const palette = useResolvedPalette();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [selected, setSelected] = useState<PosOrderRow | null>(null);
  const query = usePosOrders({ status, search });
  const { isError, error, refetch } = query;

  const orders = useMemo(
    () => filterOrders(query.data ?? [], { status, search }),
    [query.data, status, search],
  );

  const renderItem = useCallback<ListRenderItem<PosOrderRow>>(
    ({ item }) => <OrderRow order={item} onPress={setSelected} />,
    [],
  );
  const keyExtractor = useCallback((order: PosOrderRow) => order.id, []);

  const rows = useMemo(() => orders.map((order) => order), [orders]);
  const header = useMemo(
    () => (
      <View className="mb-3 gap-3 border-b border-border pb-3">
        <View className="flex-row items-center justify-between gap-2">
          <View className="min-w-0 flex-1 gap-0.5">
            <Text className="text-eyebrow font-semibold uppercase text-primary">Dispatch ledger</Text>
            <Text className="text-section font-semibold text-foreground">Orders</Text>
            <Text className="text-micro text-muted-foreground">History, refunds and returns</Text>
          </View>
          <Badge
            label={`${rows.length} shown`}
            tone="neutral"
            accessibilityLabel={`${rows.length} orders shown`}
          />
        </View>
        <SearchBar value={search} onChangeText={setSearch} placeholder="Search order, table or customer" />
        <Tabs options={ORDER_FILTERS} value={status} onChange={setStatus} label="Order status" />
      </View>
    ),
    [rows.length, search, status],
  );

  const emptyState = useMemo(
    () => (
      <EmptyState
        title={isError ? "Couldn't load orders" : "No orders found"}
        description={
          isError
            ? friendlyApiMessage(error)
            : search || status !== "ALL"
              ? "Try a different search or status filter."
              : "New sales will appear here as soon as they are placed."
        }
        icon={
          <MaterialCommunityIcons
            name={isError ? "wifi-off" : "receipt-outline"}
            size={40}
            color={palette.mutedForeground}
          />
        }
        tone={isError ? "warning" : "neutral"}
        actionLabel={isError ? "Try again" : undefined}
        onAction={isError ? () => void refetch() : undefined}
      />
    ),
    [isError, error, refetch, search, status, palette.mutedForeground],
  );

  const skeletons = useMemo(
    () => (
      <View className="mb-2 gap-2" accessibilityRole="progressbar" accessibilityLabel="Loading orders">
        {[0, 1, 2, 3].map((index) => (
          <OrderSkeleton key={index} />
        ))}
      </View>
    ),
    [],
  );

  return (
    <View className="flex-1 flex-row bg-background">
      <View className="min-w-0 flex-1 px-3 md:px-4">
        <FlashList
          data={rows}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          drawDistance={300}
          numColumns={1}
          contentContainerStyle={{ paddingTop: 12, paddingBottom: 24, flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={query.isFetching} onRefresh={() => void query.refetch()} />}
          ListHeaderComponent={
            <>
              {header}
              {query.isLoading ? skeletons : null}
            </>
          }
          ListEmptyComponent={query.isLoading ? null : emptyState}
        />
      </View>
      {/* Keep the detail sheet mounted so close animations can finish. */}
      <OrderDetailSheet key={selected?.id ?? "none"} order={selected} onClose={() => setSelected(null)} />
    </View>
  );
}
