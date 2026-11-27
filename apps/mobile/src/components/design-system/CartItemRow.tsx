import { MaterialCommunityIcons } from "@expo/vector-icons";
import { memo } from "react";
import { Image, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { formatMoney, formatQuantity } from "@/lib/money";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import { PressableScale } from "./primitives";

export interface CartItemRowProps {
  id: string;
  name: string;
  unitPriceMinor: number;
  quantity: number;
  lineTotalMinor: number;
  imageUri?: string | null;
  disabled?: boolean;
  onIncrease: (id: string) => void;
  onDecrease: (id: string) => void;
  onRemove?: (id: string) => void;
  style?: StyleProp<ViewStyle>;
}

function StepperButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: "minus" | "plus";
  label: string;
  onPress: () => void;
  disabled: boolean;
}) {
  const palette = useResolvedPalette();
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      haptic="selection"
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      className="min-h-12 min-w-12 items-center justify-center rounded-xl border border-border bg-surface hover:bg-muted active:bg-muted focus:border-ring disabled:opacity-disabled"
    >
      <MaterialCommunityIcons name={icon} size={20} color={palette.foreground} />
    </PressableScale>
  );
}

/** Cart line with 48dp steppers, tabular amounts and a separate remove action. */
export const CartItemRow = memo(function CartItemRow({
  id,
  name,
  unitPriceMinor,
  quantity,
  lineTotalMinor,
  imageUri,
  disabled = false,
  onIncrease,
  onDecrease,
  onRemove,
  style,
}: CartItemRowProps) {
  const palette = useResolvedPalette();
  return (
    <View
      className="min-h-12 flex-row items-center gap-3 border-b border-border py-2"
      accessibilityRole="none"
      accessibilityLabel={`${name}, quantity ${formatQuantity(quantity)}, ${formatMoney(lineTotalMinor)}`}
      style={style}
    >
      {imageUri ? (
        <Image
          source={{ uri: imageUri }}
          resizeMode="cover"
          className="h-12 w-12 rounded-lg bg-muted"
          accessibilityRole="image"
          accessibilityLabel={name}
        />
      ) : (
        <View className="h-12 w-12 items-center justify-center rounded-lg bg-muted" accessibilityElementsHidden>
          <MaterialCommunityIcons name="food" size={20} color={palette.mutedForeground} />
        </View>
      )}

      <View className="min-w-0 flex-1">
        <Text className="text-label font-semibold text-foreground" numberOfLines={1}>
          {name}
        </Text>
        <Text className="mt-0.5 text-caption tabular-nums text-muted-foreground">
          {formatMoney(unitPriceMinor)} each
        </Text>
      </View>

      <View className="flex-row items-center gap-1">
        <StepperButton
          icon="minus"
          label={`Decrease ${name} quantity`}
          disabled={disabled || quantity <= 1}
          onPress={() => onDecrease(id)}
        />
        <Text className="min-w-8 text-center text-body font-bold tabular-nums text-foreground" accessibilityRole="text">
          {formatQuantity(quantity)}
        </Text>
        <StepperButton
          icon="plus"
          label={`Increase ${name} quantity`}
          disabled={disabled}
          onPress={() => onIncrease(id)}
        />
      </View>

      <View className="min-w-20 items-end gap-1">
        <Text className="text-body font-bold tabular-nums text-foreground">
          {formatMoney(lineTotalMinor)}
        </Text>
        {onRemove ? (
          <PressableScale
            onPress={() => onRemove(id)}
            disabled={disabled}
            haptic="warning"
            accessibilityRole="button"
            accessibilityLabel={`Remove ${name}`}
            className="min-h-12 min-w-12 items-center justify-center rounded-xl hover:bg-muted disabled:opacity-disabled"
          >
            <MaterialCommunityIcons name="trash-can-outline" size={18} color={palette.danger} />
          </PressableScale>
        ) : null}
      </View>
    </View>
  );
});
