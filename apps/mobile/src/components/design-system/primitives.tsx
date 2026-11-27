import { memo, useCallback, useEffect, type ReactNode } from "react";
import {
  Pressable,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import Animated from "react-native-reanimated";
import { haptic, type HapticFeedback } from "./haptics";
import { usePressFeedback, usePulse } from "./motion";

export interface PressableScaleProps extends Omit<PressableProps, "onPress" | "style" | "children"> {
  children: ReactNode;
  onPress?: () => void;
  className?: string;
  contentClassName?: string;
  style?: StyleProp<ViewStyle>;
  /** Haptic fired on a committed press; pass null to opt out. */
  haptic?: HapticFeedback | null;
}

/**
 * The shared pressable: 48dp minimum target, gesture-driven scale/opacity
 * feedback, hover/focus/disabled states via NativeWind classes, and optional
 * haptics. Children are wrapped in an animated view so the touch target never
 * shrinks during the animation.
 */
export function PressableScale({
  children,
  onPress,
  className,
  contentClassName = "flex-row items-center justify-center gap-2",
  style,
  haptic: hapticKind = "impact",
  disabled,
  accessibilityRole = "button",
  accessibilityLabel,
  accessibilityState,
  onPressIn,
  onPressOut,
  onHoverIn,
  onHoverOut,
  hitSlop = 4,
  ...rest
}: PressableScaleProps) {
  const { gesture, animatedStyle, pressIn, pressOut } = usePressFeedback(Boolean(disabled));

  const handlePress = useCallback(() => {
    if (disabled) return;
    if (hapticKind) haptic(hapticKind);
    onPress?.();
  }, [disabled, hapticKind, onPress]);

  return (
    <GestureDetector gesture={gesture}>
      <Pressable
        {...rest}
        className={className}
        style={style}
        disabled={disabled}
        hitSlop={hitSlop}
        accessible={rest.accessible !== false}
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ ...accessibilityState, disabled: Boolean(disabled) }}
        onPress={handlePress}
        onPressIn={(event) => {
          pressIn();
          onPressIn?.(event);
        }}
        onPressOut={(event) => {
          pressOut();
          onPressOut?.(event);
        }}
        onHoverIn={(event) => {
          pressIn();
          onHoverIn?.(event);
        }}
        onHoverOut={(event) => {
          pressOut();
          onHoverOut?.(event);
        }}
      >
        <Animated.View style={animatedStyle} className={contentClassName} pointerEvents="box-none">
          {children}
        </Animated.View>
      </Pressable>
    </GestureDetector>
  );
}

const PulseDot = memo(function PulseDot({ delay, colorClass }: { delay: number; colorClass: string }) {
  const { animatedStyle, animate } = usePulse();
  useEffect(() => {
    const timer = setTimeout(animate, delay);
    return () => clearTimeout(timer);
  }, [animate, delay]);
  return <Animated.View style={animatedStyle} className={`h-1.5 w-1.5 rounded-full ${colorClass}`} />;
});

/** A tiny inline busy indicator: it never covers the UI or blocks input. */
export function LoadingDots({ colorClass = "bg-primary-foreground" }: { colorClass?: string }) {
  return (
    <View className="flex-row items-center gap-1" accessible accessibilityRole="text" accessibilityLabel="Loading">
      <PulseDot delay={0} colorClass={colorClass} />
      <PulseDot delay={120} colorClass={colorClass} />
      <PulseDot delay={240} colorClass={colorClass} />
    </View>
  );
}
