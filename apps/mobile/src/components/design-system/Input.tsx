import { useState, type ReactNode } from "react";
import { Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from "react-native";
import { useResolvedPalette } from "@/theme/useResolvedPalette";

export interface InputProps extends Omit<TextInputProps, "style" | "placeholderTextColor"> {
  label?: string;
  error?: string | null;
  helperText?: string;
  startElement?: ReactNode;
  endElement?: ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
}

/** Text field with label, helper/error copy, focus states and a 52dp target. */
export function Input({
  label,
  error,
  helperText,
  startElement,
  endElement,
  containerStyle,
  accessibilityLabel,
  onFocus,
  onBlur,
  editable = true,
  multiline = false,
  ...rest
}: InputProps) {
  const [focused, setFocused] = useState(false);
  const palette = useResolvedPalette();
  const hasError = Boolean(error);

  return (
    <View className="w-full gap-1" style={containerStyle}>
      {label ? (
        <Text className="text-label font-semibold text-foreground" accessibilityRole="text">
          {label}
        </Text>
      ) : null}
      <View
        className={[
          "min-h-primary flex-row items-center gap-2 rounded-sm border bg-surface px-3",
          "hover:border-ring focus:border-ring",
          hasError ? "border-danger" : "border-border",
          !editable ? "opacity-disabled" : "",
          focused ? "border-strong border-ring" : "",
        ].join(" ")}
      >
        {startElement}
        <TextInput
          {...rest}
          className={["min-h-primary flex-1 text-body text-foreground", multiline ? "py-2" : ""].join(" ")}
          placeholderClassName="text-muted-foreground"
          placeholderTextColor={palette.mutedForeground}
          editable={editable}
          multiline={multiline}
          accessibilityLabel={accessibilityLabel ?? label}
          accessibilityState={{ disabled: !editable }}
          {...{ "aria-invalid": hasError }}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
        />
        {endElement}
      </View>
      {hasError ? (
        <Text className="text-caption text-danger" accessibilityRole="alert">
          {error}
        </Text>
      ) : helperText ? (
        <Text className="text-caption text-muted-foreground">{helperText}</Text>
      ) : null}
    </View>
  );
}
