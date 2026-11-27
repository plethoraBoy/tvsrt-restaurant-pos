import { useSafeAreaInsets } from "react-native-safe-area-context";
import { safeBottomInset, safeTopInset } from "@/lib/safeArea";

export interface ClampedSafeAreaInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * Single safe-area entry point for new native screens. Some Android skins
 * report insets large enough to push the POS shell a screenful down, so top
 * and bottom values pass through the shared clamps before layout uses them.
 */
export function useClampedSafeAreaInsets(): ClampedSafeAreaInsets {
  const insets = useSafeAreaInsets();
  return {
    top: safeTopInset(insets.top),
    right: Math.max(insets.right ?? 0, 0),
    bottom: safeBottomInset(insets.bottom),
    left: Math.max(insets.left ?? 0, 0),
  };
}
