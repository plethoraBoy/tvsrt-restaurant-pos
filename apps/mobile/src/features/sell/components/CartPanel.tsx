import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { Locale } from "@restaurant-pos/configuration";
import type { PosCartLine } from "@restaurant-pos/pos-core";
import { FlashList, type ListRenderItem } from "@shopify/flash-list";
import { memo, useCallback } from "react";
import { Text, View } from "react-native";
import { Badge, Button, CartItemRow, EmptyState } from "@/components/design-system";
import { formatMoney } from "@/lib/money";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import { lineDiscountMinor, lineGrossMinor, type LineDiscountMap, type SellTotals } from "../cart";

export interface CartPanelProps {
  lines: readonly PosCartLine[];
  totals: SellTotals;
  lineDiscounts: LineDiscountMap;
  canApplyDiscount: boolean;
  billDiscountMinor: number;
  customerName: string | null;
  held: boolean;
  locale: Locale;
  onIncrease: (key: string) => void;
  onDecrease: (key: string) => void;
  onRemove: (key: string) => void;
  onLineDiscount: (key: string) => void;
  onBillDiscount: () => void;
  onHold: () => void;
  onResume: () => void;
  onClear: () => void;
  /** Fixed primary action at the foot of the phone sheet / tablet pane. */
  onCheckout: () => void;
}

const CartLine = memo(function CartLine({
  line,
  discountMinor,
  canApplyDiscount,
  locale,
  onIncrease,
  onDecrease,
  onRemove,
  onDiscount,
}: {
  line: PosCartLine;
  discountMinor: number;
  canApplyDiscount: boolean;
  locale: Locale;
  onIncrease: (key: string) => void;
  onDecrease: (key: string) => void;
  onRemove: (key: string) => void;
  onDiscount: (key: string) => void;
}) {
  const handleIncrease = useCallback(() => onIncrease(line.key), [line.key, onIncrease]);
  const handleDecrease = useCallback(() => onDecrease(line.key), [line.key, onDecrease]);
  const handleRemove = useCallback(() => onRemove(line.key), [line.key, onRemove]);
  const handleDiscount = useCallback(() => onDiscount(line.key), [line.key, onDiscount]);
  const gross = lineGrossMinor(line);

  return (
    <View className="gap-1 py-1">
      <CartItemRow
        id={line.key}
        name={line.name}
        unitPriceMinor={line.unitPriceMinor + line.addonTotalMinor}
        quantity={line.quantity}
        lineTotalMinor={gross - discountMinor}
        onIncrease={handleIncrease}
        onDecrease={handleDecrease}
        onRemove={handleRemove}
      />
      <View className="min-h-12 flex-row items-center justify-between gap-2 pl-2">
        {canApplyDiscount ? (
          <Button
            label={discountMinor > 0 ? `Discount ${formatMoney(discountMinor, locale)}` : "Line discount"}
            variant="ghost"
            size="sm"
            onPress={handleDiscount}
            accessibilityLabel={`Edit discount for ${line.name}`}
          />
        ) : (
          <Text className="text-caption text-muted-foreground">Manager approval required for discounts</Text>
        )}
      </View>
    </View>
  );
});

/** Cart body shared by the phone bottom sheet and the tablet side panel. */
export const CartPanel = memo(function CartPanel({
  lines,
  totals,
  lineDiscounts,
  canApplyDiscount,
  billDiscountMinor,
  customerName,
  held,
  locale,
  onIncrease,
  onDecrease,
  onRemove,
  onLineDiscount,
  onBillDiscount,
  onHold,
  onResume,
  onClear,
  onCheckout,
}: CartPanelProps) {
  const palette = useResolvedPalette();

  const renderLine = useCallback<ListRenderItem<PosCartLine>>(
    ({ item }) => (
      <CartLine
        line={item}
        discountMinor={lineDiscountMinor(item, lineDiscounts)}
        canApplyDiscount={canApplyDiscount}
        locale={locale}
        onIncrease={onIncrease}
        onDecrease={onDecrease}
        onRemove={onRemove}
        onDiscount={onLineDiscount}
      />
    ),
    [canApplyDiscount, lineDiscounts, locale, onDecrease, onIncrease, onLineDiscount, onRemove],
  );
  const keyExtractor = useCallback((line: PosCartLine) => line.key, []);

  return (
    <View className="min-h-0 flex-1 gap-3">
      <View className="flex-row items-center justify-between gap-2">
        <View className="min-w-0 flex-1 gap-0.5">
          <Text className="text-title font-bold text-foreground" accessibilityRole="header">
            Current bill
          </Text>
          <Text className="text-caption text-muted-foreground">Edit quantities, discounts and notes</Text>
        </View>
        <Badge label={totals.itemCount} tone="primary" accessibilityLabel={`${totals.itemCount} items in cart`} />
      </View>

      {held ? <Badge label="Bill held" tone="warning" dot accessibilityLabel="This bill is held" /> : null}

      <FlashList
        className="min-h-0 flex-1"
        data={lines as PosCartLine[]}
        keyExtractor={keyExtractor}
        renderItem={renderLine}
        drawDistance={200}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <EmptyState
            title="Your cart is empty"
            description="Tap a product or scan a barcode to start a bill."
            icon={<MaterialCommunityIcons name="cart-outline" size={40} color={palette.mutedForeground} />}
          />
        }
      />

      <View className="gap-1 rounded-2xl border border-border bg-surface p-3">
        <Row label="Subtotal" value={formatMoney(totals.subtotalMinor, locale)} />
        {totals.discountMinor > 0 ? (
          <Row label="Discounts" value={`- ${formatMoney(totals.discountMinor, locale)}`} tone="success" />
        ) : null}
        {totals.serverProvided && totals.cgstMinor > 0 ? (
          <Row label="CGST" value={formatMoney(totals.cgstMinor, locale)} />
        ) : null}
        {totals.serverProvided && totals.sgstMinor > 0 ? (
          <Row label="SGST" value={formatMoney(totals.sgstMinor, locale)} />
        ) : null}
        {totals.serverProvided && totals.igstMinor > 0 ? (
          <Row label="IGST" value={formatMoney(totals.igstMinor, locale)} />
        ) : null}
        <Row
          label="Tax"
          value={totals.serverProvided ? formatMoney(totals.taxMinor, locale) : "Calculated at checkout"}
        />
        <View className="my-1 h-px bg-border" />
        <Row label="Total" value={formatMoney(totals.totalMinor, locale)} bold />
      </View>

      <View
        className="min-h-12 flex-row items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3"
        accessibilityRole="text"
        accessibilityLabel={`Customer: ${customerName ?? "none attached"}`}
      >
        <View className="min-w-0 flex-1 gap-0.5">
          <Text className="text-caption text-muted-foreground">Customer</Text>
          <Text className="text-label font-semibold text-foreground" numberOfLines={1}>
            {customerName ?? "No customer attached"}
          </Text>
        </View>
        <MaterialCommunityIcons
          name={customerName ? "account-check-outline" : "account-outline"}
          size={20}
          color={palette.mutedForeground}
        />
      </View>

      <View className="flex-row flex-wrap gap-2">
        <View className="min-w-32 flex-1">
          <Button
            label={billDiscountMinor > 0 ? `Bill discount ${formatMoney(billDiscountMinor, locale)}` : "Bill discount"}
            variant="secondary"
            size="sm"
            disabled={!canApplyDiscount || lines.length === 0}
            onPress={onBillDiscount}
          />
        </View>
        <View className="min-w-24 flex-1">
          <Button label="Hold bill" variant="secondary" size="sm" disabled={lines.length === 0} onPress={onHold} />
        </View>
        <View className="min-w-24 flex-1">
          <Button label="Resume held" variant="secondary" size="sm" disabled={!held} onPress={onResume} />
        </View>
        <View className="min-w-24 flex-1">
          <Button label="Clear" variant="ghost" size="sm" disabled={lines.length === 0} onPress={onClear} />
        </View>
      </View>

      <Button
        label={`Checkout · ${formatMoney(totals.totalMinor, locale)}`}
        size="lg"
        block
        onPress={onCheckout}
        disabled={lines.length === 0}
        accessibilityLabel={`Go to checkout, total ${formatMoney(totals.totalMinor, locale)}`}
      />
    </View>
  );
});

function Row({
  label,
  value,
  bold = false,
  tone = "default",
}: {
  label: string;
  value: string;
  bold?: boolean;
  tone?: "default" | "success";
}) {
  return (
    <View
      className="min-h-6 flex-row items-center justify-between gap-3"
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${label}: ${value}`}
    >
      <Text className={`text-label ${bold ? "font-bold text-foreground" : "text-muted-foreground"}`}>{label}</Text>
      <Text
        className={`text-label tabular-nums ${tone === "success" ? "text-success" : "font-semibold text-foreground"}`}
      >
        {value}
      </Text>
    </View>
  );
}
