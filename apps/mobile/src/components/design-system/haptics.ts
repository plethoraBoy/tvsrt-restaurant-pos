import * as Haptics from "expo-haptics";

export type HapticFeedback = "selection" | "impact" | "success" | "warning" | "error";

/**
 * Fire-and-forget haptics. Haptics are unavailable on some devices/web and on
 * older Android API levels, so every call is guarded and never blocks a press.
 */
export function haptic(feedback: HapticFeedback = "impact"): void {
  try {
    switch (feedback) {
      case "selection":
        void Haptics.selectionAsync().catch(() => undefined);
        break;
      case "success":
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
        break;
      case "warning":
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
        break;
      case "error":
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
        break;
      default:
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    }
  } catch {
    // Missing native module / unsupported platform: haptics are optional.
  }
}
