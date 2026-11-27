import type { ReactNode } from "react";
import { ScrollView, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { PressableScale } from "./primitives";

export interface ChipProps {
  label: string;
  onPress: () => void;
  selected?: boolean;
  icon?: ReactNode;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/** Filter chip: selected state, 48dp target, haptic selection feedback. */
export function Chip({
  label,
  onPress,
  selected = false,
  icon,
  disabled = false,
  accessibilityLabel,
  style,
}: ChipProps) {
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      haptic="selection"
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected, disabled }}
      style={style}
      className={[
        "min-h-12 flex-row items-center gap-2 rounded-full border px-4",
        "hover:bg-muted active:bg-muted focus:border-ring disabled:opacity-disabled",
        selected ? "border-primary bg-primary-light" : "border-border bg-surface",
      ].join(" ")}
    >
      {icon}
      <Text className={`text-label font-semibold ${selected ? "text-primary" : "text-foreground"}`} numberOfLines={1}>
        {label}
      </Text>
    </PressableScale>
  );
}

export interface TabOption<T extends string> {
  key: T;
  label: string;
  icon?: ReactNode;
}

export interface TabsProps<T extends string> {
  options: readonly TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label?: string;
  style?: StyleProp<ViewStyle>;
}

/** Horizontal tabs with an animated selection pill and accessible tab roles. */
export function Tabs<T extends string>({ options, value, onChange, label = "Tabs", style }: TabsProps<T>) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      className="flex-row gap-2"
      contentContainerStyle={{ gap: 8, paddingHorizontal: 2 }}
      accessibilityRole="tablist"
      accessibilityLabel={label}
      style={style}
    >
      {options.map((option) => (
        <View key={option.key} accessibilityRole="tab" accessibilityState={{ selected: option.key === value }}>
          <Chip
            label={option.label}
            icon={option.icon}
            selected={option.key === value}
            onPress={() => onChange(option.key)}
            accessibilityLabel={option.label}
          />
        </View>
      ))}
    </ScrollView>
  );
}
