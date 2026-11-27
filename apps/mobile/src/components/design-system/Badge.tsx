import { Text, View, type StyleProp, type ViewStyle } from "react-native";

export type BadgeTone = "neutral" | "primary" | "success" | "warning" | "danger" | "info";

export interface BadgeProps {
  label: string | number;
  tone?: BadgeTone;
  dot?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

const TONES: Record<BadgeTone, { surface: string; text: string; dot: string }> = {
  neutral: { surface: "bg-muted border-border", text: "text-muted-foreground", dot: "bg-muted-foreground" },
  primary: { surface: "bg-primary-light border-primary", text: "text-primary", dot: "bg-primary" },
  success: { surface: "bg-surface border-success", text: "text-success", dot: "bg-success" },
  warning: { surface: "bg-surface border-warning", text: "text-warning", dot: "bg-warning" },
  danger: { surface: "bg-surface border-danger", text: "text-danger", dot: "bg-danger" },
  info: { surface: "bg-surface border-info", text: "text-info", dot: "bg-info" },
};

/** Compact status pill; numeric labels are tabular so columns line up. */
export function Badge({ label, tone = "neutral", dot = false, style, accessibilityLabel }: BadgeProps) {
  const tokens = TONES[tone];
  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel ?? String(label)}
      className={`min-h-6 flex-row items-center gap-1 rounded-full border px-2 py-0.5 ${tokens.surface}`}
      style={style}
    >
      {dot ? <View className={`h-1.5 w-1.5 rounded-full ${tokens.dot}`} /> : null}
      <Text className={`text-caption font-semibold tabular-nums ${tokens.text}`} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}
