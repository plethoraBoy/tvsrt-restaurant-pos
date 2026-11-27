import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { Locale } from "@restaurant-pos/configuration";
import { memo, useCallback, useMemo } from "react";
import { Text, View } from "react-native";
import { Chip, Input, NumericKeypad, Tabs, type TabOption } from "@/components/design-system";
import { CHECKOUT_PAYMENT_METHODS, type CheckoutPaymentMethod } from "@/lib/api/payments";
import { formatMoney } from "@/lib/money";
import { useResolvedPalette } from "@/theme/useResolvedPalette";

const METHOD_LABELS: Record<CheckoutPaymentMethod, string> = {
  CASH: "Cash",
  CARD: "Card",
  UPI: "UPI",
};

const METHOD_ICONS: Record<CheckoutPaymentMethod, "cash" | "credit-card" | "qrcode"> = {
  CASH: "cash",
  CARD: "credit-card",
  UPI: "qrcode",
};

export interface PaymentPanelProps {
  method: CheckoutPaymentMethod;
  onMethodChange: (method: CheckoutPaymentMethod) => void;
  amountMinor: number;
  tenderText: string;
  onTenderTextChange: (text: string) => void;
  quickAmounts: readonly number[];
  changeMinor: number;
  locale: Locale;
  disabled?: boolean;
  /** Step-scoped rendering: method only, amount only, or both inline. */
  phase?: "method" | "amount" | "all";
}

/** Method picker, cash entry and change display. All maths stays in minor units. */
export const PaymentPanel = memo(function PaymentPanel({
  method,
  onMethodChange,
  amountMinor,
  tenderText,
  onTenderTextChange,
  quickAmounts,
  changeMinor,
  locale,
  disabled = false,
  phase = "all",
}: PaymentPanelProps) {
  const palette = useResolvedPalette();
  const isCash = method === "CASH";
  const showMethod = phase === "method" || phase === "all";
  const showAmount = phase === "amount" || phase === "all";

  const setAmount = useCallback((minor: number) => onTenderTextChange((minor / 100).toFixed(2)), [onTenderTextChange]);

  const methodOptions = useMemo<readonly TabOption<CheckoutPaymentMethod>[]>(
    () =>
      CHECKOUT_PAYMENT_METHODS.map((value) => ({
        key: value,
        label: METHOD_LABELS[value],
        icon: <MaterialCommunityIcons name={METHOD_ICONS[value]} size={18} color={palette.foreground} />,
      })),
    [palette.foreground],
  );

  return (
    <View className="gap-3">
      {showMethod ? (
        <View className="gap-2">
          <Tabs options={methodOptions} value={method} onChange={onMethodChange} label="Payment method" />
          <Text className="text-caption text-muted-foreground">
            Select how the customer is paying. Exact amount is collected on the next step.
          </Text>
        </View>
      ) : null}

      {showAmount && isCash ? (
        <View className="gap-3">
          <Input
            label="Cash received"
            value={tenderText}
            onChangeText={onTenderTextChange}
            placeholder="0.00"
            keyboardType="decimal-pad"
            editable={!disabled}
            accessibilityLabel="Cash received in rupees"
            helperText="Enter rupees; paise are stored as integer minor units."
          />
          <View className="flex-row flex-wrap gap-2" accessibilityRole="none" accessibilityLabel="Quick cash amounts">
            {quickAmounts.map((minor) => (
              <Chip
                key={minor}
                label={formatMoney(minor, locale)}
                onPress={() => setAmount(minor)}
                disabled={disabled}
                accessibilityLabel={`Set cash received to ${formatMoney(minor, locale)}`}
              />
            ))}
          </View>
          <NumericKeypad value={tenderText} onChange={onTenderTextChange} label="Cash received keypad" />
          <View
            className="min-h-12 flex-row items-center justify-between rounded-xl border border-border bg-surface px-3"
            accessibilityRole="text"
            accessibilityLabel={
              changeMinor >= 0
                ? `Change due ${formatMoney(changeMinor, locale)}`
                : `Need ${formatMoney(-changeMinor, locale)} more`
            }
          >
            <Text className="text-label text-muted-foreground">Change due</Text>
            <Text className={`text-label font-bold tabular-nums ${changeMinor < 0 ? "text-danger" : "text-success"}`}>
              {changeMinor < 0 ? `Need ${formatMoney(-changeMinor, locale)}` : formatMoney(changeMinor, locale)}
            </Text>
          </View>
        </View>
      ) : null}

      {showAmount && !isCash ? (
        <View
          className="min-h-12 flex-row items-center gap-2 rounded-xl border border-border bg-surface px-3"
          accessibilityRole="text"
          accessibilityLabel={`Pay ${formatMoney(amountMinor, locale)} by ${METHOD_LABELS[method]}`}
        >
          <MaterialCommunityIcons
            name={method === "CARD" ? "credit-card-outline" : "qrcode"}
            size={20}
            color={palette.mutedForeground}
          />
          <Text className="min-w-0 flex-1 text-label text-muted-foreground">
            {method === "CARD" ? "Collect the card payment on the terminal." : "Ask the customer to scan the UPI code."}
          </Text>
          <Text className="text-label font-bold tabular-nums text-foreground">{formatMoney(amountMinor, locale)}</Text>
        </View>
      ) : null}
    </View>
  );
});
