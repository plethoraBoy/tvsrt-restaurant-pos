import { memo, useCallback } from "react";
import { Text, View, type StyleProp, type ViewStyle } from "react-native";
import { appendDecimal, appendDigit, backspace } from "@/lib/numericKeypad";
import { PressableScale } from "./primitives";

const BACKSPACE = "⌫";
const DIGIT_ROWS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
] as const;

const KEY_LABELS: Record<string, string> = {
  "0": "Zero",
  "1": "One",
  "2": "Two",
  "3": "Three",
  "4": "Four",
  "5": "Five",
  "6": "Six",
  "7": "Seven",
  "8": "Eight",
  "9": "Nine",
  ".": "Decimal point",
  [BACKSPACE]: "Delete last digit",
};

interface KeypadKeyProps {
  value: string;
  onKey: (value: string) => void;
}

const KeypadKey = memo(function KeypadKey({ value, onKey }: KeypadKeyProps) {
  const handlePress = useCallback(() => onKey(value), [onKey, value]);
  return (
    <PressableScale
      onPress={handlePress}
      haptic="selection"
      accessibilityRole="button"
      accessibilityLabel={KEY_LABELS[value] ?? value}
      className="min-h-14 min-w-14 flex-1 items-center justify-center rounded-xl border border-border bg-surface shadow-sm hover:bg-muted active:bg-muted focus:border-ring disabled:opacity-disabled"
      contentClassName="items-center justify-center"
    >
      <Text className="text-display font-semibold text-foreground" accessibilityElementsHidden>
        {value}
      </Text>
    </PressableScale>
  );
});

export interface NumericKeypadProps {
  value: string;
  onChange: (value: string) => void;
  decimal?: boolean;
  maxLength?: number;
  label?: string;
  onConfirm?: () => void;
  style?: StyleProp<ViewStyle>;
}

/** POS keypad: 56dp keys, tabular value display, tablet-friendly width. */
export function NumericKeypad({
  value,
  onChange,
  decimal = true,
  maxLength = 12,
  label = "Numeric keypad",
  onConfirm,
  style,
}: NumericKeypadProps) {
  const handleKey = useCallback(
    (key: string) => {
      if (key === BACKSPACE) onChange(backspace(value));
      else if (key === ".") onChange(appendDecimal(value));
      else onChange(appendDigit(value, key, maxLength));
    },
    [maxLength, onChange, value],
  );

  const bottomRow = decimal ? [".", "0", BACKSPACE] : ["", "0", BACKSPACE];
  const rows = [...DIGIT_ROWS, bottomRow] as readonly (readonly string[])[];

  return (
    <View
      accessible
      accessibilityRole="none"
      accessibilityLabel={label}
      className="w-full gap-2 sm:w-80"
      style={style}
    >
      <View className="min-h-12 items-center justify-center rounded-xl bg-muted px-4 py-2">
        <Text className="text-price-lg font-bold tabular-nums text-foreground">{value || "0"}</Text>
      </View>
      {rows.map((row, rowIndex) => (
        <View key={rowIndex} className="flex-row gap-2">
          {row.map((key, index) =>
            key === "" ? (
              <View key={`spacer-${index}`} className="min-h-14 min-w-14 flex-1" />
            ) : (
              <KeypadKey key={`${rowIndex}-${index}`} value={key} onKey={handleKey} />
            ),
          )}
        </View>
      ))}
      {onConfirm ? (
        <PressableScale
          onPress={onConfirm}
          haptic="success"
          accessibilityRole="button"
          accessibilityLabel="Confirm amount"
          className="mt-2 min-h-12 items-center justify-center rounded-xl bg-primary px-4 hover:bg-primary-hover active:bg-primary-hover focus:border-ring disabled:opacity-disabled"
        >
          <Text className="text-label font-semibold text-primary-foreground">Confirm</Text>
        </PressableScale>
      ) : null}
    </View>
  );
}
