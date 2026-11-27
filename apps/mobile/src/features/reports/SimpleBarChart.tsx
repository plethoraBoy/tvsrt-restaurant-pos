import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Text, View } from "react-native";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import { barPercent } from "@/lib/api/reports";

export interface ChartDatum {
  label: string;
  valueMinor: number;
}

export interface SimpleBarChartProps {
  data: readonly ChartDatum[];
  /** Formats the accessibility label and the value shown under each bar. */
  formatValue: (minor: number) => string;
  emptyLabel?: string;
}

/**
 * Dependency-free bar chart built from Views. Heights are percentages of the
 * largest value; no charting library is added to the app.
 */
export function SimpleBarChart({ data, formatValue, emptyLabel = "No data yet" }: SimpleBarChartProps) {
  const palette = useResolvedPalette();
  const max = data.reduce((highest, datum) => Math.max(highest, datum.valueMinor), 0);

  if (!data.length) {
    return (
      <View
        className="min-h-28 items-center justify-center gap-2 rounded-2xl border border-border bg-surface p-4"
        accessible
        accessibilityRole="summary"
        accessibilityLabel={emptyLabel}
      >
        <MaterialCommunityIcons name="chart-bar" size={32} color={palette.mutedForeground} />
        <Text className="text-center text-body text-muted-foreground">{emptyLabel}</Text>
      </View>
    );
  }

  return (
    <View
      className="w-full gap-3 rounded-2xl border border-border bg-surface p-3 shadow-sm"
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Bar chart: ${data.map((datum) => `${datum.label} ${formatValue(datum.valueMinor)}`).join(", ")}`}
    >
      <View className="relative h-32 w-full flex-row items-end justify-between gap-2">
        <View className="absolute inset-x-0 top-1/2 h-px bg-border" />
        {data.map((datum, index) => (
          <View key={`${datum.label}-${index}`} className="min-w-8 flex-1 items-center justify-end gap-1">
            <Text className="text-caption font-semibold tabular-nums text-foreground">
              {formatValue(datum.valueMinor)}
            </Text>
            <View
              className="w-full rounded-t-lg bg-primary"
              style={{ height: `${barPercent(datum.valueMinor, max)}%`, minHeight: 4 }}
            />
          </View>
        ))}
      </View>
      <View className="w-full flex-row justify-between gap-2 border-t border-border pt-2">
        {data.map((datum, index) => (
          <Text
            key={`label-${datum.label}-${index}`}
            className="min-w-8 flex-1 text-center text-caption text-muted-foreground"
            numberOfLines={1}
          >
            {datum.label}
          </Text>
        ))}
      </View>
    </View>
  );
}
