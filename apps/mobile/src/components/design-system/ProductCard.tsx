import { MaterialCommunityIcons } from "@expo/vector-icons";
import { memo, useState } from "react";
import { Image, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { formatMoney } from "@/lib/money";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import { Badge } from "./Badge";
import { PressableScale } from "./primitives";

export interface ProductCardProps {
  id: string;
  name: string;
  priceMinor: number;
  description?: string;
  imageUri?: string | null;
  badge?: string;
  soldOut?: boolean;
  onPress: (id: string) => void;
  onQuickAdd?: (id: string) => void;
  style?: StyleProp<ViewStyle>;
}

/** Dense catalog ledger row: thumbnail, identity, price and one quick action. */
export const ProductCard = memo(function ProductCard({
  id,
  name,
  priceMinor,
  description,
  imageUri,
  badge,
  soldOut = false,
  onPress,
  onQuickAdd,
  style,
}: ProductCardProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const palette = useResolvedPalette();
  const price = formatMoney(priceMinor);

  return (
    <View
      className="min-h-16 w-full flex-row items-center gap-3 rounded-sm border border-border bg-surface px-3 py-2"
      style={style}
      accessible
      accessibilityRole="none"
      accessibilityLabel={`${name}, ${price}${soldOut ? ", sold out" : ""}`}
    >
      <PressableScale
        onPress={() => onPress(id)}
        disabled={soldOut}
        accessibilityRole="button"
        accessibilityLabel={`View ${name}`}
        accessibilityState={{ disabled: soldOut }}
        className="h-12 w-12 shrink-0 overflow-hidden rounded-sm disabled:opacity-disabled"
        contentClassName="h-12 w-12 items-center justify-center"
      >
        {imageUri && !imageFailed ? (
          <Image
            source={{ uri: imageUri }}
            resizeMode="cover"
            resizeMethod="resize"
            className="h-12 w-12 rounded-sm bg-muted"
            accessibilityRole="image"
            accessibilityLabel={name}
            onError={() => setImageFailed(true)}
          />
        ) : (
          <View
            className="h-12 w-12 items-center justify-center rounded-sm bg-muted"
            accessibilityRole="image"
            accessibilityLabel={`${name} placeholder`}
          >
            <MaterialCommunityIcons name="silverware-fork-knife" size={20} color={palette.mutedForeground} />
          </View>
        )}
      </PressableScale>

      <View className="min-w-0 flex-1 gap-0.5">
        <View className="min-w-0 flex-row items-center gap-2">
          <Text className="min-w-0 flex-1 text-label font-semibold text-foreground" numberOfLines={1}>
            {name}
          </Text>
          {badge ? <Badge label={badge} tone={soldOut ? "danger" : "primary"} /> : null}
        </View>
        <Text className="text-micro text-muted-foreground" numberOfLines={1}>
          {description ?? (soldOut ? "Sold out" : "Available")}
        </Text>
      </View>

      <View className="shrink-0 items-end gap-1">
        <Text className="text-total font-semibold tabular-nums text-foreground" accessibilityRole="text">
          {price}
        </Text>
        {onQuickAdd ? (
          <PressableScale
            onPress={() => onQuickAdd(id)}
            disabled={soldOut}
            haptic="success"
            accessibilityRole="button"
            accessibilityLabel={`Add ${name} to cart`}
            accessibilityState={{ disabled: soldOut }}
            className="h-12 min-w-12 items-center justify-center rounded-sm border border-primary bg-primary px-2 hover:bg-primary-hover active:bg-primary-hover focus:border-ring disabled:opacity-disabled"
          >
            <MaterialCommunityIcons name="plus" size={18} color={palette.primaryForeground} />
          </PressableScale>
        ) : null}
      </View>
    </View>
  );
});
