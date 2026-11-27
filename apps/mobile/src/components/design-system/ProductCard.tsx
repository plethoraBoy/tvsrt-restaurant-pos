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

/** Menu tile: square image, two-line name, and a bottom-aligned price row. */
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
      className="w-full gap-2 rounded-2xl border border-border bg-surface p-3 shadow-sm md:p-4"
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
        className="w-full overflow-hidden rounded-xl disabled:opacity-disabled"
        contentClassName="items-stretch"
      >
        {imageUri && !imageFailed ? (
          <Image
            source={{ uri: imageUri }}
            resizeMode="cover"
            resizeMethod="resize"
            className="aspect-square w-full rounded-xl bg-muted"
            accessibilityRole="image"
            accessibilityLabel={name}
            onError={() => setImageFailed(true)}
          />
        ) : (
          <View
            className="aspect-square w-full items-center justify-center rounded-xl bg-muted"
            accessibilityRole="image"
            accessibilityLabel={`${name} placeholder`}
          >
            <MaterialCommunityIcons name="silverware-fork-knife" size={32} color={palette.mutedForeground} />
          </View>
        )}
      </PressableScale>

      <View className="min-h-10 flex-row items-start justify-between gap-2">
        <View className="min-w-0 flex-1">
          <Text className="text-card-title font-bold text-foreground" numberOfLines={2}>
            {name}
          </Text>
          {description ? (
            <Text className="mt-0.5 text-caption text-muted-foreground" numberOfLines={1}>
              {description}
            </Text>
          ) : null}
        </View>
        {badge ? <Badge label={badge} tone={soldOut ? "danger" : "primary"} /> : null}
      </View>

      <View className="mt-auto flex-row items-center justify-between gap-2">
        <Text className="text-price font-bold tabular-nums text-foreground" accessibilityRole="text">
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
            className="h-12 min-w-12 items-center justify-center rounded-xl border border-primary bg-primary px-3 hover:bg-primary-hover active:bg-primary-hover focus:border-ring disabled:opacity-disabled"
          >
            <MaterialCommunityIcons name="plus" size={20} color={palette.primaryForeground} />
          </PressableScale>
        ) : null}
      </View>
    </View>
  );
});
