import { useEffect } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { MOTION } from "@/theme/tokens";

export interface SkeletonProps {
  width?: number | string;
  height?: number;
  circle?: boolean;
  className?: string;
  style?: StyleProp<ViewStyle>;
}

/** Non-blocking shimmer placeholder. Uses reanimated (UI thread) only. */
export function Skeleton({ width = "100%", height = 16, circle = false, className = "", style }: SkeletonProps) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withRepeat(
      withTiming(1, { duration: MOTION.shimmer, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
    );
  }, [progress]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: 0.35 + 0.45 * progress.value,
  }));

  return (
    <Animated.View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading"
      accessibilityState={{ busy: true }}
      style={[{ width, height, borderRadius: circle ? 9999 : 8 } as ViewStyle, style]}
      className={`bg-muted ${className}`}
      pointerEvents="none"
    >
      <Animated.View style={animatedStyle} className="h-full w-full rounded-xl bg-border" />
    </Animated.View>
  );
}

export function SkeletonLine({ width = "100%" }: { width?: number | string }) {
  return <Skeleton width={width} height={14} className="rounded-lg" />;
}

/** Product-ledger placeholder: thumbnail + two text lines. */
export function SkeletonCard() {
  return (
    <View className="min-h-16 w-full flex-row items-center gap-3 border-b border-border py-2">
      <Skeleton width={48} height={48} className="rounded-sm" />
      <View className="min-w-0 flex-1 gap-2">
        <SkeletonLine width="80%" />
        <SkeletonLine width="45%" />
      </View>
    </View>
  );
}

/** Cart-list placeholder: thumbnail + two text lines. */
export function SkeletonRow() {
  return (
    <View className="min-h-12 flex-row items-center gap-3 py-2">
      <Skeleton width={48} height={48} className="rounded-lg" />
      <View className="flex-1 gap-2">
        <SkeletonLine width="70%" />
        <SkeletonLine width="40%" />
      </View>
      <Skeleton width={64} height={20} className="rounded-lg" />
    </View>
  );
}

