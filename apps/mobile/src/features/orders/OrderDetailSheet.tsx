import { MaterialCommunityIcons } from "@expo/vector-icons";
import { formatDateTime } from "@restaurant-pos/shared";
import { useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import {
  AppCard,
  AppInput,
  Badge,
  BottomSheet,
  Button,
  Chip,
  haptic,
} from "@/components/design-system";
import { REFUND_PERMISSION } from "@/features/settings/screenAccess";
import { parseMoneyInputToMinor } from "@/features/sell/cart";
import { friendlyApiMessage } from "@/lib/api/errors";
import { createRefundIdempotencyKey, type PosOrderRow } from "@/lib/api/orders";
import { formatMoney } from "@/lib/money";
import { useAccess } from "@/providers/AccessProvider";
import { useLocale } from "@/providers/LocaleProvider";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import { statusLabel, statusTone, useRefundOrder } from "./hooks";

const QUICK_REASONS = ["Duplicate charge", "Item returned", "Order cancelled"] as const;

export interface OrderDetailSheetProps {
  order: PosOrderRow | null;
  onClose: () => void;
}

/**
 * Order detail + refund/return flow. All amounts stay in integer minor units.
 * The parent remounts this sheet with `key={order.id}` so form state and the
 * idempotency key always belong to exactly one order.
 */
export function OrderDetailSheet({ order, onClose }: OrderDetailSheetProps) {
  const palette = useResolvedPalette();
  const { locale } = useLocale();
  const { can } = useAccess();
  const refund = useRefundOrder();
  const canRefund = can(REFUND_PERMISSION);
  const keyRef = useRef<string | null>(null);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ensureKey = () => {
    if (!keyRef.current) keyRef.current = createRefundIdempotencyKey();
    return keyRef.current;
  };

  const submit = () => {
    if (!order) return;
    const amountMinor = parseMoneyInputToMinor(amount);
    if (amountMinor <= 0) {
      setError("Enter an amount greater than zero.");
      haptic("error");
      return;
    }
    if (amountMinor > order.maxRefundMinor) {
      setError(`You can refund up to ${formatMoney(order.maxRefundMinor, locale)} on this order.`);
      haptic("error");
      return;
    }
    if (!reason.trim()) {
      setError("Enter a reason for the refund.");
      haptic("error");
      return;
    }
    setError(null);
    // The key is created once per attempt and reused if the POST fails.
    const idempotencyKey = ensureKey();
    refund.mutate(
      { orderId: order.id, amountMinor, reason: reason.trim(), idempotencyKey },
      {
        onSuccess: () => {
          haptic("success");
          setAmount("");
          setReason("");
          setReviewing(false);
          keyRef.current = null;
          onClose();
        },
        onError: (mutationError) => {
          haptic("error");
          setError(friendlyApiMessage(mutationError));
        },
      },
    );
  };

  return (
    <BottomSheet
      visible={Boolean(order)}
      onClose={onClose}
      title={order ? `Order ${order.orderNumber}` : "Order"}
      accessibilityLabel="Order details"
      snapPoints={["60%", "92%"]}
    >
      {order ? (
        <ScrollView
          className="min-h-0 flex-1"
          contentContainerClassName="gap-3 pb-8"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View className="flex-row items-center justify-between gap-2">
            <Badge label={statusLabel(order.status)} tone={statusTone(order.status)} dot />
            <Text className="text-caption text-muted-foreground" numberOfLines={1}>
              {order.createdAt ? formatDateTime(order.createdAt, locale) : "Just now"}
            </Text>
          </View>

          <AppCard className="gap-2">
            <View className="min-h-12 flex-row items-center justify-between gap-2">
              <Text className="text-title font-bold text-foreground">Items</Text>
              <Badge label={order.itemCount} tone="primary" accessibilityLabel={`${order.itemCount} items`} />
            </View>
            {order.items.length ? (
              order.items.map((item, index) => (
                <View
                  key={`${item.name}-${index}`}
                  className="min-h-12 flex-row items-center justify-between gap-2 border-b border-border"
                  accessibilityRole="text"
                  accessibilityLabel={`${item.quantity} × ${item.name}, ${formatMoney(item.totalMinor, locale)}`}
                >
                  <Text className="min-w-0 flex-1 text-body text-foreground" numberOfLines={1}>
                    {item.quantity} × {item.name}
                  </Text>
                  <Text className="shrink-0 text-label font-semibold tabular-nums text-foreground">
                    {formatMoney(item.totalMinor, locale)}
                  </Text>
                </View>
              ))
            ) : (
              <Text className="text-body text-muted-foreground">No line items were returned for this order.</Text>
            )}
            <View className="flex-row items-center justify-between gap-2 pt-1">
              <Text className="text-label font-bold text-foreground">Total</Text>
              <Text className="text-price font-bold tabular-nums text-foreground">
                {formatMoney(order.totalMinor, locale)}
              </Text>
            </View>
          </AppCard>

          {order.payments.length ? (
            <View className="gap-1">
              <Text className="text-label font-bold text-muted-foreground">Payments</Text>
              {order.payments.map((payment, index) => (
                <View
                  key={`${payment.method}-${index}`}
                  className="min-h-12 flex-row items-center justify-between gap-2 border-b border-border"
                  accessibilityRole="text"
                  accessibilityLabel={`${payment.method}, ${formatMoney(payment.amountMinor, locale)}`}
                >
                  <Text className="text-body text-muted-foreground">{payment.method}</Text>
                  <Text className="text-label tabular-nums text-foreground">
                    {formatMoney(payment.amountMinor, locale)}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          <View className="h-px bg-border" />
          <View className="flex-row items-center gap-2">
            <MaterialCommunityIcons name="rotate-left" size={18} color={palette.primary} />
            <Text className="text-section font-extrabold text-foreground">Return / refund</Text>
          </View>

          {canRefund ? (
            <View className="gap-3">
              <View className="min-h-12 flex-row items-center justify-between gap-2 rounded-xl border border-border bg-muted px-3">
                <Text className="text-label text-muted-foreground">Refundable on this order</Text>
                <Text className="text-label font-bold tabular-nums text-foreground">
                  {formatMoney(order.maxRefundMinor, locale)}
                </Text>
              </View>

              <AppInput
                label="Refund amount"
                value={amount}
                onChangeText={(value) => {
                  setAmount(value);
                  setError(null);
                }}
                placeholder="0.00"
                keyboardType="decimal-pad"
                error={error}
              />

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                className="flex-row"
                contentContainerClassName="gap-2"
                keyboardShouldPersistTaps="handled"
                accessibilityRole="tablist"
                accessibilityLabel="Quick refund reasons"
              >
                {QUICK_REASONS.map((option) => (
                  <Chip
                    key={option}
                    label={option}
                    selected={reason === option}
                    onPress={() => {
                      haptic("selection");
                      setReason(option);
                      setError(null);
                    }}
                  />
                ))}
              </ScrollView>

              <AppInput
                label="Reason"
                value={reason}
                onChangeText={(value) => {
                  setReason(value);
                  setError(null);
                }}
                placeholder="Why is this being refunded?"
                multiline
              />

              {reviewing ? (
                <AppCard className="gap-1 border-danger">
                  <View className="min-h-12 flex-row items-center gap-2">
                    <MaterialCommunityIcons name="alert-circle-outline" size={20} color={palette.danger} />
                    <Text className="text-title font-bold text-foreground">Review refund</Text>
                  </View>
                  <Text className="text-body font-semibold text-foreground">
                    {formatMoney(parseMoneyInputToMinor(amount), locale)} to {order.orderNumber} · {reason || "No reason"}
                  </Text>
                  <Text className="text-caption text-muted-foreground">
                    This cannot be undone. A single idempotency key protects against double refunds.
                  </Text>
                </AppCard>
              ) : null}

              <View className="gap-2">
                {reviewing ? (
                  <>
                    <Button
                      label={refund.isPending ? "Refunding…" : "Confirm refund"}
                      variant="danger"
                      onPress={submit}
                      loading={refund.isPending}
                      iconLeft={<MaterialCommunityIcons name="rotate-left" size={18} color={palette.primaryForeground} />}
                    />
                    <Button label="Back" variant="ghost" onPress={() => setReviewing(false)} disabled={refund.isPending} />
                  </>
                ) : (
                  <Button
                    label="Review refund"
                    variant="outline"
                    onPress={() => {
                      const minor = parseMoneyInputToMinor(amount);
                      if (minor <= 0 || minor > order.maxRefundMinor || !reason.trim()) {
                        setError("Enter a valid amount and reason before reviewing.");
                        haptic("error");
                        return;
                      }
                      setError(null);
                      setReviewing(true);
                    }}
                  />
                )}
              </View>
            </View>
          ) : (
            <AppCard className="flex-row items-start gap-2">
              <MaterialCommunityIcons name="lock-outline" size={20} color={palette.mutedForeground} />
              <Text className="min-w-0 flex-1 text-body text-muted-foreground">
                Your role can view orders but not issue refunds. Ask a manager with the payments.refund permission.
              </Text>
            </AppCard>
          )}
        </ScrollView>
      ) : null}
    </BottomSheet>
  );
}
