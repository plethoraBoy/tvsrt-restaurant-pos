import { useNetworkState } from "expo-network";
import { Text, View } from "react-native";
import { Badge, type BadgeTone } from "./Badge";

export interface ConnectionBadgeProps {
  /** Override the live state (e.g. from a socket status store). */
  online?: boolean;
  compact?: boolean;
  style?: import("react-native").StyleProp<import("react-native").ViewStyle>;
}

/** Live connectivity pill driven by expo-network; never blocks the UI. */
export function ConnectionBadge({ online: onlineProp, compact = false, style }: ConnectionBadgeProps) {
  const { isConnected, isInternetReachable } = useNetworkState();
  const online = onlineProp ?? Boolean(isConnected && isInternetReachable !== false);
  const pending = isInternetReachable === null && onlineProp === undefined;
  const tone: BadgeTone = pending ? "neutral" : online ? "success" : "danger";
  const label = pending ? "Checking…" : online ? "Online" : "Offline";

  return (
    <View accessibilityRole="summary" accessibilityLabel={`Connection: ${label}`} style={style}>
      <Badge label={compact ? (online && !pending ? "On" : label) : label} tone={tone} dot />
      {!compact && !online && !pending ? (
        <Text className="mt-1 text-caption text-muted-foreground">Working offline</Text>
      ) : null}
    </View>
  );
}
