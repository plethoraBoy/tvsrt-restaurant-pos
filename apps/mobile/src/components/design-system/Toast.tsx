import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Text, View } from "react-native";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import { haptic, type HapticFeedback } from "./haptics";
import { PressableScale } from "./primitives";

export type ToastTone = "info" | "success" | "warning" | "error";

export interface ToastMessage {
  id: number;
  message: string;
  tone: ToastTone;
}

export interface ToastContextValue {
  show: (message: string, tone?: ToastTone) => void;
  success: (message: string) => void;
  warning: (message: string) => void;
  error: (message: string) => void;
  dismiss: (id: number) => void;
  messages: readonly ToastMessage[];
}

const ToastContext = createContext<ToastContextValue | null>(null);
const DURATION_MS = 3200;
const MAX_VISIBLE = 3;

const TONE_CLASSES: Record<ToastTone, string> = {
  info: "border-info",
  success: "border-success",
  warning: "border-warning",
  error: "border-danger",
};

const TONE_ICONS: Record<ToastTone, React.ComponentProps<typeof MaterialCommunityIcons>["name"]> = {
  info: "information",
  success: "check-circle",
  warning: "alert-circle",
  error: "close-circle",
};

const TONE_HAPTICS: Record<ToastTone, HapticFeedback> = {
  info: "selection",
  success: "success",
  warning: "warning",
  error: "error",
};

/** A single non-blocking toast. */
export function Toast({ message, tone, onDismiss }: ToastMessage & { onDismiss?: () => void }) {
  const palette = useResolvedPalette();
  return (
    <View
      accessible
      accessibilityRole="alert"
      accessibilityLabel={message}
      className={`min-h-12 w-full max-w-lg flex-row items-center gap-3 rounded-xl border bg-surface px-3 py-2 shadow-md ${TONE_CLASSES[tone]}`}
    >
      <MaterialCommunityIcons name={TONE_ICONS[tone]} size={20} color={palette.foreground} />
      <Text className="min-w-0 flex-1 text-label font-semibold text-foreground" numberOfLines={3}>
        {message}
      </Text>
      {onDismiss ? (
        <PressableScale
          onPress={onDismiss}
          haptic={null}
          accessibilityRole="button"
          accessibilityLabel="Dismiss notification"
          className="min-h-12 min-w-12 items-center justify-center rounded-xl hover:bg-muted focus:border-ring"
        >
          <MaterialCommunityIcons name="close" size={18} color={palette.mutedForeground} />
        </PressableScale>
      ) : null}
    </View>
  );
}

/** Queue provider. Timers only remove toasts; they never block the UI. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<ToastMessage[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setMessages((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback((message: string, tone: ToastTone = "info") => {
    haptic(TONE_HAPTICS[tone]);
    const id = nextId.current++;
    setMessages((current) => [...current.slice(-(MAX_VISIBLE - 1)), { id, message, tone }]);
  }, []);

  useEffect(() => {
    if (!messages.length) return;
    const timers = messages.map((toast) => setTimeout(() => dismiss(toast.id), DURATION_MS));
    return () => timers.forEach(clearTimeout);
  }, [messages, dismiss]);

  const value = useMemo<ToastContextValue>(
    () => ({
      show,
      success: (message) => show(message, "success"),
      warning: (message) => show(message, "warning"),
      error: (message) => show(message, "error"),
      dismiss,
      messages,
    }),
    [show, dismiss, messages],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <View
        pointerEvents="box-none"
        className="absolute inset-x-4 bottom-safe z-50 items-center gap-2"
        style={{ zIndex: 1000 }}
      >
        {messages.map((toast) => (
          <Toast key={toast.id} {...toast} onDismiss={() => dismiss(toast.id)} />
        ))}
      </View>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const value = useContext(ToastContext);
  if (!value) throw new Error("useToast must be used inside the design-system ToastProvider");
  return value;
}
