import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import { Button } from "./Button";

export interface EmptyStateProps {
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: ReactNode;
  tone?: "neutral" | "success" | "warning" | "danger";
}

const TONE_BG: Record<NonNullable<EmptyStateProps["tone"]>, string> = {
  neutral: "bg-muted",
  success: "bg-success/15",
  warning: "bg-warning/15",
  danger: "bg-danger/15",
};

/** Empty/error/offline state: icon, headline, one explanation, one action. */
export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  icon,
  tone = "neutral",
}: EmptyStateProps) {
  const palette = useResolvedPalette();
  const iconColor =
    tone === "success"
      ? palette.success
      : tone === "warning"
        ? palette.warning
        : tone === "danger"
          ? palette.danger
          : palette.mutedForeground;

  return (
    <View
      className="min-h-12 flex-1 items-center justify-center gap-3 px-4 py-8"
      accessible
      accessibilityRole="summary"
      accessibilityLabel={description ? `${title}. ${description}` : title}
    >
      <View className={`h-16 w-16 items-center justify-center rounded-full ${TONE_BG[tone]}`}>
        {icon ?? <MaterialCommunityIcons name="tag-outline" size={32} color={iconColor} />}
      </View>
      <Text className="text-center text-title font-bold text-foreground" numberOfLines={2}>
        {title}
      </Text>
      {description ? (
        <Text className="max-w-md text-center text-body text-muted-foreground" numberOfLines={4}>
          {description}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <Button label={actionLabel} onPress={onAction} variant="outline" size="md" block />
      ) : null}
    </View>
  );
}
