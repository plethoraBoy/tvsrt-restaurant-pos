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

/** Compact phone command bar: review cart on the left, checkout on the right. */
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
      className="absolute inset-x-0 bottom-safe z-20 gap-2 border-t border-border bg-surface px-3 pt-2 md:hidden"
      accessibilityRole="summary"
      accessibilityLabel={`Cart summary, ${itemCount} items, total ${total}`}
    >
      <View className="min-h-12 flex-row items-center gap-3">
        <PressableScale
          onPress={onPress}
          haptic="selection"
          accessibilityRole="button"
          accessibilityLabel={`Review cart, ${itemCount} items, total ${total}`}
          className="min-h-12 rounded-sm bg-primary px-3"
          contentClassName="min-h-12 flex-row items-center gap-2"
        >
          <MaterialCommunityIcons name="cart-outline" size={20} color={palette.primaryForeground} />
          <Text className="text-label font-semibold text-primary-foreground" numberOfLines={1}>
            Cart
          </Text>
        </PressableScale>

        <View className="min-w-0 flex-1 flex-row items-center gap-2">
          <Badge label={itemCount} tone="primary" accessibilityLabel={`${itemCount} items`} />
          {held ? <Badge label="Held" tone="warning" dot accessibilityLabel="Bill held" /> : null}
          <Text className="min-w-0 flex-1 text-micro text-muted-foreground" numberOfLines={1}>
            {itemCount > 0 ? "Review the bill" : "Add products to start a sale"}
          </Text>
        </View>

        <Text className="shrink-0 text-price font-semibold tabular-nums text-foreground" accessibilityRole="text">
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
