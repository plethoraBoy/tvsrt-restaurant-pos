import { Modal, Pressable, Text, View } from "react-native";
import { Button } from "./Button";

export interface ConfirmationDialogProps {
  visible: boolean;
  title: string;
  description?: string | null;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "primary" | "danger";
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Native confirmation surface for destructive or irreversible actions. The
 * Android back button and backdrop both cancel; no web-style dialog is used.
 */
export function ConfirmationDialog({
  visible,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "danger",
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmationDialogProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <View className="flex-1 items-center justify-center bg-black/60 px-4">
        <Pressable
          onPress={onCancel}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Dismiss dialog"
          className="absolute inset-0"
        />
        <View
          accessible
          accessibilityRole="alert"
          accessibilityLabel={title}
          className="z-10 w-full max-w-sm gap-4 rounded-2xl border border-border bg-surface p-5 shadow-lg"
        >
          <View className="gap-1">
            <Text className="text-title font-bold text-foreground" numberOfLines={2}>
              {title}
            </Text>
            {description ? (
              <Text className="text-body text-muted-foreground" numberOfLines={4}>
                {description}
              </Text>
            ) : null}
          </View>
          <View className="flex-row gap-2">
            <View className="flex-1">
              <Button label={cancelLabel} variant="outline" onPress={onCancel} disabled={busy} block />
            </View>
            <View className="flex-1">
              <Button
                label={confirmLabel}
                variant={tone}
                onPress={onConfirm}
                loading={busy}
                testID="confirmation-dialog-confirm"
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}
