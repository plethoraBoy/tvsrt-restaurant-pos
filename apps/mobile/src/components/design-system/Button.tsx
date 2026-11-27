import type { ReactNode } from "react";
import { Text, type StyleProp, type ViewStyle } from "react-native";
import { LoadingDots, PressableScale } from "./primitives";

export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  iconLeft?: ReactNode;
  iconRight?: ReactNode;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  /** Full width on phone, auto width from tablet up. */
  block?: boolean;
}

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-primary border-primary hover:bg-primary-hover active:bg-primary-hover focus:border-ring",
  secondary: "bg-secondary border-border hover:bg-muted active:bg-muted focus:border-ring",
  outline: "bg-transparent border-border hover:bg-muted active:bg-muted focus:border-ring",
  ghost: "bg-transparent border-transparent hover:bg-muted active:bg-muted focus:border-ring",
  danger: "bg-danger border-danger hover:opacity-90 active:opacity-80 focus:border-ring",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "min-h-12 rounded-lg px-3 py-1.5",
  md: "min-h-primary rounded-xl px-4 py-2",
  lg: "min-h-14 rounded-xl px-6 py-3",
};

const LABELS: Record<ButtonVariant, string> = {
  primary: "text-primary-foreground",
  secondary: "text-foreground",
  outline: "text-foreground",
  ghost: "text-foreground",
  danger: "text-primary-foreground",
};

/** Primary action control with accessible pressed, focus, disabled and busy states. */
export function Button({
  label,
  onPress,
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  iconLeft,
  iconRight,
  accessibilityLabel,
  testID,
  style,
  block = false,
}: ButtonProps) {
  const isDisabled = disabled || loading;
  return (
    <PressableScale
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      testID={testID}
      style={style}
      haptic={variant === "danger" ? "warning" : "impact"}
      className={[
        "min-w-touch self-stretch flex-row items-center justify-center border shadow-sm",
        "disabled:opacity-disabled disabled:shadow-none",
        VARIANTS[variant],
        SIZES[size],
        block ? "w-full md:w-auto" : "w-full sm:w-auto",
      ].join(" ")}
    >
      {loading ? (
        <>
          <Text className={`text-label font-semibold ${LABELS[variant]}`}>{label}</Text>
          <LoadingDots colorClass="bg-primary-foreground" />
        </>
      ) : (
        <>
          {iconLeft}
          <Text className={`text-label font-semibold ${LABELS[variant]}`} numberOfLines={1}>
            {label}
          </Text>
          {iconRight}
        </>
      )}
    </PressableScale>
  );
}
