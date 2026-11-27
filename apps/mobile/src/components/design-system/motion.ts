import { Gesture } from "react-native-gesture-handler";
import {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { MOTION } from "@/theme/tokens";

/**
 * Shared gesture-handler + reanimated press feedback: a subtle scale/opacity
 * response on press, with no JS-side blocking spinner. The same callbacks are
 * wired to RN Pressable events so feedback still works if gestures are disabled.
 */
export function usePressFeedback(disabled = false) {
  const progress = useSharedValue(0);

  const pressIn = (): void => {
    if (disabled) return;
    progress.value = withTiming(1, {
      duration: MOTION.pressIn,
      easing: Easing.out(Easing.quad),
    });
  };

  const pressOut = (): void => {
    progress.value = withTiming(0, {
      duration: MOTION.pressOut,
      easing: Easing.out(Easing.quad),
    });
  };

  const gesture = Gesture.Tap()
    .enabled(!disabled)
    .onStart(pressIn)
    .onEnd(pressOut)
    .onFinalize(pressOut);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - 0.025 * progress.value }],
    opacity: 1 - 0.06 * progress.value,
  }));

  return { gesture, animatedStyle, pressIn, pressOut };
}

/** Reused by loading indicators so they never block touches. */
export function usePulse() {
  const progress = useSharedValue(0);
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: 0.35 + 0.65 * progress.value,
    transform: [{ scale: 0.85 + 0.15 * progress.value }],
  }));
  const animate = (): void => {
    progress.value = withRepeat(
      withTiming(1, { duration: MOTION.shimmer, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
    );
  };
  return { animatedStyle, animate };
}
