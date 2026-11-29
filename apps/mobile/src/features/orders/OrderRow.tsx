import { MaterialCommunityIcons } from "@expo/vector-icons";
import { formatDateTime } from "@restaurant-pos/shared";
import { memo } from "react";
import { Text, View } from "react-native";
import { Badge, PressableScale } from "@/components/design-system";
import type { PosOrderRow } from "@/lib/api/orders";
import { formatMoney } from "@/lib/money";
import { useLocale } from "@/providers/LocaleProvider";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import { statusLabel, statusTone } from "./hooks";

export interface OrderRowProps {
  order: PosOrderRow;
  onPress: (order: PosOrderRow) => void;
}

/** Dense dispatch-ledger row: identity, total, status, time and item metadata. */
export const OrderRow = memo(function OrderRow({ order, onPress }: OrderRowProps) {
  const { locale } = useLocale();
  const palette = useResolvedPalette();
  const time = order.createdAt ? formatDateTime(order.createdAt, locale) : "Just now";

  return (
    <PressableScale
      onPress={() => onPress(order)}
      accessibilityRole="button"
      accessibilityLabel={`${order.orderNumber}, ${statusLabel(order.status)}, ${formatMoney(order.totalMinor, locale)}`}
      className="min-h-16 w-full gap-1 border-b border-border px-1 py-2 hover:bg-muted active:bg-muted focus:border-ring"
      contentClassName="w-full flex-col gap-1"
    >
      <View className="w-full flex-row items-center justify-between gap-3">
        <Text className="min-w-0 flex-1 text-label font-semibold text-foreground" numberOfLines={1}>
          {order.orderNumber}
        </Text>
        <Text className="shrink-0 text-total font-semibold tabular-nums text-foreground" numberOfLines={1}>
          {formatMoney(order.totalMinor, locale)}
        </Text>
      </View>

      <View className="w-full flex-row items-center justify-between gap-3">
        <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
          <MaterialCommunityIcons name="clock-outline" size={13} color={palette.mutedForeground} />
          <Text className="min-w-0 flex-1 text-micro text-muted-foreground" numberOfLines={1}>
            {order.tableNumber ? `Table ${order.tableNumber} · ` : ""}
            {time}
          </Text>
        </View>
        <Badge label={statusLabel(order.status)} tone={statusTone(order.status)} dot />
      </View>

      <View className="w-full flex-row items-center justify-between gap-2">
        <Text className="min-w-0 flex-1 text-micro text-muted-foreground" numberOfLines={1}>
          {order.itemCount} {order.itemCount === 1 ? "item" : "items"}
          {order.customerName ? ` · ${order.customerName}` : ""}
        </Text>
        {order.refundedMinor > 0 ? (
          <View className="shrink-0 flex-row items-center gap-1">
            <MaterialCommunityIcons name="rotate-left" size={13} color={palette.warning} />
            <Text className="text-micro font-semibold tabular-nums text-warning" numberOfLines={1}>
              {formatMoney(order.refundedMinor, locale)} refunded
            </Text>
          </View>
        ) : null}
      </View>
    </PressableScale>
  );
});
