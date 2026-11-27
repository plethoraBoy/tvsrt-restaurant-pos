import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { Locale } from "@restaurant-pos/configuration";
import { memo } from "react";
import { Text, View } from "react-native";
import { Badge, Button, PressableScale } from "@/components/design-system";
import { formatMoney } from "@/lib/money";
import { useResolvedPalette } from "@/theme/useResolvedPalette";

export interface CartSummaryBarProps {
  itemCount: number;
  totalMinor: number;
  held: boolean;
  locale: Locale;
  /** Phones open the cart sheet; tablets use the persistent side panel. */
  onPress: () => void;
  /** The single primary action on the phone Sell screen. */
  onCheckout: () => void;
}

/** Sticky phone summary: cart details on top, one full-width primary action below. */
export const CartSummaryBar = memo(function CartSummaryBar({
  itemCount,
  totalMinor,
  held,
  locale,
  onPress,
  onCheckout,
}: CartSummaryBarProps) {
  const palette = useResolvedPalette();
  const total = formatMoney(totalMinor, locale);

  return (
    <View
      className="absolute inset-x-4 bottom-safe z-20 gap-2 rounded-2xl border border-border bg-surface-raised p-3 shadow-lg md:hidden"
      accessibilityRole="summary"
      accessibilityLabel={`Cart summary, ${itemCount} items, total ${total}`}
    >
      <View className="flex-row items-center gap-3">
        <PressableScale
          onPress={onPress}
          haptic="selection"
          accessibilityRole="button"
          accessibilityLabel={`Review cart, ${itemCount} items, total ${total}`}
          className="h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary"
        >
          <MaterialCommunityIcons name="cart-outline" size={22} color={palette.primaryForeground} />
        </PressableScale>

        <View className="min-w-0 flex-1 gap-0.5">
          <View className="flex-row items-center gap-2">
            <Text className="text-label font-bold text-foreground" numberOfLines={1}>
              Cart
            </Text>
            <Badge label={itemCount} tone="primary" accessibilityLabel={`${itemCount} items`} />
            {held ? <Badge label="Held" tone="warning" dot accessibilityLabel="Bill held" /> : null}
          </View>
          <Text className="text-caption text-muted-foreground" numberOfLines={1}>
            {itemCount > 0 ? "Tap to review the bill" : "Add products to start a sale"}
          </Text>
        </View>

        <Text className="text-price font-bold tabular-nums text-foreground" accessibilityRole="text">
          {total}
        </Text>
      </View>

      <Button
        label="Checkout"
        size="md"
        onPress={onCheckout}
        disabled={itemCount === 0}
        block
        accessibilityLabel="Go to checkout"
      />
    </View>
  );
});
