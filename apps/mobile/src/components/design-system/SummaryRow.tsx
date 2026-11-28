import { Text, View } from "react-native";

export interface SummaryRowProps {
  label: string;
  value: string;
  bold?: boolean;
  tone?: "default" | "success";
  dense?: boolean;
}

/** One labelled money or status line shared by the cart and checkout review. */
export function SummaryRow({ label, value, bold = false, tone = "default", dense = false }: SummaryRowProps) {
  return (
    <View
      className={`${dense ? "min-h-6" : "min-h-12"} flex-row items-center justify-between gap-3`}
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${label}: ${value}`}
    >
      <Text className={`text-label ${bold ? "font-bold text-foreground" : "text-muted-foreground"}`}>{label}</Text>
      <Text
        className={`text-label tabular-nums ${
          tone === "success" ? "text-success" : bold ? "font-bold text-foreground" : "text-foreground"
        }`}
      >
        {value}
      </Text>
    </View>
  );
}
