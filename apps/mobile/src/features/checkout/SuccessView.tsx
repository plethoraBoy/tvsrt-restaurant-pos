import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { Locale } from "@restaurant-pos/configuration";
import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { Badge, BottomSheet, Button } from "@/components/design-system";
import type { CheckoutPaymentMethod } from "@/lib/api/payments";
import { formatMoney } from "@/lib/money";
import { useResolvedPalette } from "@/theme/useResolvedPalette";

export interface SuccessViewProps {
  offline: boolean;
  orderId: string;
  amountMinor: number;
  method: CheckoutPaymentMethod;
  changeMinor: number;
  locale: Locale;
  onDone: () => void;
}

/** Honest confirmation: a queued sale is never presented as a paid sale. */
export function SuccessView({ offline, orderId, amountMinor, method, changeMinor, locale, onDone }: SuccessViewProps) {
  const palette = useResolvedPalette();
  const [receiptOpen, setReceiptOpen] = useState(false);
  const openReceipt = useCallback(() => setReceiptOpen(true), []);
  const closeReceipt = useCallback(() => setReceiptOpen(false), []);

  return (
    <View
      className="min-h-0 flex-1 items-center justify-center gap-4 px-4 py-8"
      accessibilityRole="summary"
      accessibilityLabel={offline ? "Sale saved offline" : "Payment recorded"}
    >
      <View
        className={`h-20 w-20 items-center justify-center rounded-full ${offline ? "bg-warning/15" : "bg-success/15"}`}
        accessibilityRole="image"
        accessibilityLabel={offline ? "Queued for sync" : "Recorded"}
      >
        <MaterialCommunityIcons
          name={offline ? "cloud-upload-outline" : "check-circle-outline"}
          size={44}
          color={offline ? palette.warning : palette.success}
        />
      </View>

      <Text className="text-center text-section font-extrabold text-foreground" accessibilityRole="header">
        {offline ? "Sale saved offline" : "Payment recorded"}
      </Text>
      <Text className="max-w-md text-center text-body text-muted-foreground">
        {offline
          ? "The order and payment are queued on this device and will sync automatically when the server is reachable."
          : "The order and payment were recorded by the server. You can keep selling."}
      </Text>

      <View className="w-full max-w-md gap-1 rounded-2xl border border-border bg-surface p-4">
        <View
          className="min-h-12 flex-row items-center justify-between gap-2"
          accessibilityRole="text"
          accessibilityLabel={`Order reference ${orderId}`}
        >
          <Text className="text-label text-muted-foreground">Order</Text>
          <Text className="text-label font-semibold text-foreground" numberOfLines={1}>
            {orderId}
          </Text>
        </View>
        <View
          className="min-h-12 flex-row items-center justify-between gap-2"
          accessibilityRole="text"
          accessibilityLabel={`Amount ${formatMoney(amountMinor, locale)}`}
        >
          <Text className="text-label text-muted-foreground">{offline ? "Queued amount" : "Paid"}</Text>
          <Text className="text-price font-bold tabular-nums text-foreground">{formatMoney(amountMinor, locale)}</Text>
        </View>
        <View
          className="min-h-12 flex-row items-center justify-between gap-2"
          accessibilityRole="text"
          accessibilityLabel={`Payment method ${method}`}
        >
          <Text className="text-label text-muted-foreground">Method</Text>
          <Badge label={method} tone="primary" dot />
        </View>
        {method === "CASH" && changeMinor > 0 ? (
          <View
            className="min-h-12 flex-row items-center justify-between gap-2"
            accessibilityRole="text"
            accessibilityLabel={`Change due ${formatMoney(changeMinor, locale)}`}
          >
            <Text className="text-label text-muted-foreground">Change</Text>
            <Text className="text-label font-bold tabular-nums text-success">{formatMoney(changeMinor, locale)}</Text>
          </View>
        ) : null}
        {offline ? (
          <View className="min-h-12 flex-row items-center gap-2" accessibilityRole="text">
            <MaterialCommunityIcons name="information-outline" size={18} color={palette.warning} />
            <Text className="min-w-0 flex-1 text-caption text-muted-foreground">Status: pending sync</Text>
          </View>
        ) : null}
      </View>

      <View className="w-full max-w-md flex-row gap-2">
        <View className="min-w-32 flex-1">
          <Button label="View receipt" variant="secondary" onPress={openReceipt} accessibilityLabel="View receipt" />
        </View>
        <View className="min-w-32 flex-1">
          <Button label="Done" onPress={onDone} accessibilityLabel="Finish checkout" />
        </View>
      </View>

      <BottomSheet
        visible={receiptOpen}
        onClose={closeReceipt}
        title="Receipt"
        snapPoints={["48%"]}
        accessibilityLabel="Receipt sheet"
      >
        <View className="w-full max-w-xs self-center gap-2 rounded-2xl border border-border bg-surface p-4" accessibilityRole="text" accessibilityLabel={`Receipt for order ${orderId}`}>
          <Text className="text-center text-card-title font-bold text-foreground">Receipt</Text>
          <View className="my-1 h-px bg-border" />
          <Text className="text-label text-muted-foreground">Order · {orderId}</Text>
          <Text className="text-label text-muted-foreground">Method · {method}</Text>
          <Text className="text-title font-bold tabular-nums text-foreground">{formatMoney(amountMinor, locale)}</Text>
          {offline ? (
            <Text className="text-caption text-warning">Pending sync — receipt available once the sale is recorded.</Text>
          ) : null}
          <View className="my-1 h-px bg-border" />
          <Text className="text-caption text-muted-foreground">
            Printing is handled from the desktop POS.
          </Text>
        </View>
      </BottomSheet>
    </View>
  );
}
