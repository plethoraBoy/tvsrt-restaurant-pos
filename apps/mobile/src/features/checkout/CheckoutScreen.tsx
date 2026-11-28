import { MaterialCommunityIcons } from "@expo/vector-icons";
import { API_ROUTES } from "@restaurant-pos/configuration";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import {
  Badge,
  Button,
  EmptyState,
  SkeletonLine,
  StatusBadge,
  haptic,
  useToast,
} from "@/components/design-system";
import { sqliteQueueDatabase } from "@/features/offline/db";
import { buildOfflineSaleRows, enqueueOfflineSale } from "@/features/offline/queue";
import { classifyFailure } from "@/features/offline/worker";
import { calculateSellTotals, parseMoneyInputToMinor } from "@/features/sell/cart";
import { useSellUiStore } from "@/features/sell/store";
import { friendlyApiMessage } from "@/lib/api/errors";
import { posApi } from "@/lib/api/client";
import {
  buildCreateOrderInput,
  createOrderIdentity,
  orderIdFromResponse,
  postCreateOrder,
} from "@/lib/api/orders";
import {
  buildPaymentInput,
  changeDueMinor,
  postPayment,
  quickCashAmounts,
  type CheckoutPaymentMethod,
} from "@/lib/api/payments";
import { formatMoney } from "@/lib/money";
import type { CreateOrderInput, RecordPaymentInput } from "@restaurant-pos/validation";
import { useLocale } from "@/providers/LocaleProvider";
import { useSessionStore } from "@/store/session";
import { useCartStore } from "@/stores/cart";
import { usePreferencesStore } from "@/stores/preferences";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import { PaymentPanel } from "./PaymentPanel";
import { SuccessView } from "./SuccessView";

export interface CheckoutScreenProps {
  /** Provided by the in-app flow; the standalone route uses router.back(). */
  onBack?: () => void;
}

interface CheckoutResult {
  offline: boolean;
  orderId: string;
  amountMinor: number;
  method: CheckoutPaymentMethod;
  changeMinor: number;
}

const STEPS = ["Method", "Amount", "Review", "Confirm"] as const;
type StepIndex = 0 | 1 | 2 | 3;

const METHOD_LABELS: Record<CheckoutPaymentMethod, string> = {
  CASH: "Cash",
  CARD: "Card",
  UPI: "UPI",
};

function minorToInput(minor: number): string {
  return minor > 0 ? (minor / 100).toFixed(2) : "";
}

/** Checkout: four explicit steps, idempotent payment, reliable offline queue. */
export function CheckoutScreen({ onBack }: CheckoutScreenProps) {
  const toast = useToast();
  const { locale } = useLocale();
  const palette = useResolvedPalette();
  const connectionStatus = useSessionStore((state) => state.connectionStatus);
  const setPendingSync = useSessionStore((state) => state.setPendingSync);

  const lines = useCartStore((state) => state.lines);
  const charges = useCartStore((state) => state.charges);
  const notes = useCartStore((state) => state.notes);
  const orderType = useCartStore((state) => state.orderType);
  const tableId = useCartStore((state) => state.tableId);
  const customerId = useCartStore((state) => state.customerId);
  const customerName = useCartStore((state) => state.customerName);
  const clearCart = useCartStore((state) => state.clear);
  const lineDiscounts = useSellUiStore((state) => state.lineDiscounts);
  const serverTotals = useSellUiStore((state) => state.serverTotals);
  const resetSellUi = useSellUiStore((state) => state.reset);

  const totals = useMemo(
    () =>
      calculateSellTotals({
        lines,
        billDiscountMinor: charges.orderDiscountMinor,
        lineDiscounts,
        serverTotals,
      }),
    [charges.orderDiscountMinor, lineDiscounts, lines, serverTotals],
  );

  const branchesQuery = useQuery({
    queryKey: ["pos", "checkout", "branches"],
    queryFn: () => posApi.get<{ id: string }[]>(API_ROUTES.branches),
    staleTime: 60_000,
  });

  const [method, setMethod] = useState<CheckoutPaymentMethod>("CASH");
  const [tenderText, setTenderText] = useState(() => minorToInput(totals.totalMinor));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CheckoutResult | null>(null);
  const [step, setStep] = useState<StepIndex>(0);

  const tenderedMinor = parseMoneyInputToMinor(tenderText);
  const changeMinor = method === "CASH" ? changeDueMinor(totals.totalMinor, tenderedMinor) : 0;
  const insufficient = method === "CASH" && changeMinor < 0;
  const quickAmounts = useMemo(() => quickCashAmounts(totals.totalMinor), [totals.totalMinor]);

  const refreshPending = useCallback(async () => {
    setPendingSync(await sqliteQueueDatabase.pendingCount());
  }, [setPendingSync]);

  const finishSale = async (offline: boolean, orderId: string) => {
    if (offline) {
      haptic("warning");
      toast.warning("Sale saved offline. It will sync automatically when the server is reachable.");
    } else {
      haptic("success");
      toast.success("Payment recorded.");
    }
    setResult({
      offline,
      orderId,
      amountMinor: totals.totalMinor,
      method,
      changeMinor: method === "CASH" ? Math.max(0, changeMinor) : 0,
    });
    await clearCart();
    resetSellUi();
    await refreshPending();
  };

  const queueSale = async (
    order: CreateOrderInput,
    payment: RecordPaymentInput,
    serverId: string | null,
    alreadySynced: boolean,
  ) => {
    const rows = buildOfflineSaleRows({
      order,
      payment,
      serverOrderId: serverId,
      orderStatus: alreadySynced ? "SYNCED" : "PENDING",
    });
    await enqueueOfflineSale(sqliteQueueDatabase, rows);
    await refreshPending();
  };

  const handlePay = async () => {
    // A second press (tap, keyboard, a11y) must never start a second sale.
    if (busy) return;
    if (totals.itemCount === 0) {
      haptic("error");
      toast.error("Add items to the bill before checkout.");
      return;
    }
    if (insufficient) {
      haptic("error");
      toast.error(`Collect ${formatMoney(-changeMinor, locale)} more before completing this sale.`);
      return;
    }

    setBusy(true);
    try {
      const identity = createOrderIdentity();
      const preferredBranchId = usePreferencesStore.getState().branchId;
      const branch =
        branchesQuery.data?.find((candidate) => candidate.id === preferredBranchId) ??
        branchesQuery.data?.[0];
      if (!branch) {
        haptic("error");
        toast.error("No branch is available. Sync branches before taking payment.");
        setBusy(false);
        return;
      }
      const branchId = branch.id;

      const orderInput = buildCreateOrderInput({
        lines,
        identity,
        branchId,
        orderType,
        lineDiscounts,
        billDiscountMinor: charges.orderDiscountMinor,
        serviceChargeMinor: charges.serviceChargeMinor,
        deliveryChargeMinor: charges.deliveryChargeMinor,
        tableId,
        customerId,
        notes,
      });
      const provisionalPayment = buildPaymentInput({
        orderId: identity.clientId,
        amountMinor: totals.totalMinor,
        method,
        key: identity.clientId,
      });

      let orderId = identity.clientId;
      let serverOrderId: string | null = null;
      let orderSynced = false;

      if (connectionStatus !== "offline") {
        try {
          const response = await postCreateOrder(orderInput);
          serverOrderId = orderIdFromResponse(response);
          orderId = serverOrderId ?? orderId;
          orderSynced = true;
        } catch (error) {
          if (classifyFailure(error) === "retry") {
            await queueSale(orderInput, provisionalPayment, null, false);
            await finishSale(true, identity.clientId);
            return;
          }
          throw error;
        }
      }

      const paymentInput: RecordPaymentInput = { ...provisionalPayment, orderId };
      try {
        if (connectionStatus !== "offline") await postPayment(paymentInput);
      } catch (error) {
        if (classifyFailure(error) === "retry") {
          await queueSale(orderInput, paymentInput, serverOrderId, orderSynced);
          await finishSale(true, identity.clientId);
          return;
        }
        throw error;
      }

      if (connectionStatus === "offline") {
        await queueSale(orderInput, provisionalPayment, null, false);
        await finishSale(true, identity.clientId);
        return;
      }
      await finishSale(false, orderId);
    } catch (error) {
      haptic("error");
      toast.error(friendlyApiMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const goBackStep = useCallback(() => setStep((current) => Math.max(0, current - 1) as StepIndex), []);
  const goNextStep = useCallback(() => setStep((current) => Math.min(3, current + 1) as StepIndex), []);

  if (result) {
    return (
      <View className="flex-1 bg-background">
        <SuccessView
          offline={result.offline}
          orderId={result.orderId}
          amountMinor={result.amountMinor}
          method={result.method}
          changeMinor={result.changeMinor}
          locale={locale}
          onDone={() => setResult(null)}
        />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-background"
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={8}
    >
      <View className="flex-row items-center justify-between gap-2 px-4 pt-2">
        <Text className="min-w-0 flex-1 text-caption text-muted-foreground" numberOfLines={1}>
          {STEPS[step]} · {totals.itemCount} items · {formatMoney(totals.totalMinor, locale)}
        </Text>
        {onBack ? (
          <Button
            label="Back"
            variant="ghost"
            size="sm"
            iconLeft={<MaterialCommunityIcons name="arrow-left" size={18} color={palette.foreground} />}
            onPress={onBack}
            accessibilityLabel="Back to selling"
          />
        ) : null}
      </View>

      {connectionStatus === "offline" ? (
        <View
          className="mx-4 mt-3 min-h-12 flex-row items-center gap-2 rounded-xl border border-warning bg-surface px-3 py-2"
          accessibilityRole="alert"
          accessibilityLabel="Offline sale notice"
        >
          <MaterialCommunityIcons name="wifi-off" size={18} color={palette.warning} />
          <Text className="min-w-0 flex-1 text-label text-foreground">
            Offline. The sale will be saved on this device and synced later.
          </Text>
          <StatusBadge status="offline" compact />
        </View>
      ) : null}

      <View className="flex-row items-start gap-2 px-4 pt-3">
        {STEPS.map((label, index) => (
          <View key={label} className="min-w-0 flex-1 gap-1">
            <Badge
              label={index < step ? "Done" : index + 1}
              tone={index === step ? "primary" : index < step ? "success" : "neutral"}
              dot={index === step}
              accessibilityLabel={`Step ${index + 1}: ${label}${index === step ? ", current" : ""}`}
            />
            <Text
              className={`text-caption ${index === step ? "font-semibold text-primary" : "text-muted-foreground"}`}
              numberOfLines={1}
            >
              {label}
            </Text>
          </View>
        ))}
      </View>

      {lines.length === 0 ? (
        <View className="min-h-0 flex-1 items-center justify-center px-4">
          <EmptyState
            title="Nothing to check out"
            description="Add products on the Sell screen, then come back to collect payment."
            actionLabel={onBack ? "Back to Sell" : undefined}
            onAction={onBack}
            icon={<MaterialCommunityIcons name="cart-outline" size={40} color={palette.mutedForeground} />}
          />
        </View>
      ) : (
        <>
          <ScrollView className="min-h-0 flex-1" showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <View className="gap-4 px-4 py-4">
              {step === 0 ? (
                <View className="gap-3 rounded-2xl border border-border bg-surface p-4">
                  <Text className="text-title font-bold text-foreground" accessibilityRole="header">
                    1 · Payment method
                  </Text>
                  <PaymentPanel
                    phase="method"
                    method={method}
                    onMethodChange={setMethod}
                    amountMinor={totals.totalMinor}
                    tenderText={tenderText}
                    onTenderTextChange={setTenderText}
                    quickAmounts={quickAmounts}
                    changeMinor={changeMinor}
                    locale={locale}
                    disabled={busy}
                  />
                </View>
              ) : null}

              {step === 1 ? (
                <View className="gap-3 rounded-2xl border border-border bg-surface p-4">
                  <Text className="text-title font-bold text-foreground" accessibilityRole="header">
                    2 · Amount &amp; change
                  </Text>
                  <PaymentPanel
                    phase="amount"
                    method={method}
                    onMethodChange={setMethod}
                    amountMinor={totals.totalMinor}
                    tenderText={tenderText}
                    onTenderTextChange={setTenderText}
                    quickAmounts={quickAmounts}
                    changeMinor={changeMinor}
                    locale={locale}
                    disabled={busy}
                  />
                  {insufficient ? (
                    <View
                      className="min-h-12 flex-row items-center gap-2 rounded-xl border border-danger bg-surface px-3 py-2"
                      accessibilityRole="alert"
                    >
                      <MaterialCommunityIcons name="alert-circle-outline" size={18} color={palette.danger} />
                      <Text className="min-w-0 flex-1 text-label text-danger">
                        Collect {formatMoney(-changeMinor, locale)} more before continuing.
                      </Text>
                    </View>
                  ) : null}
                </View>
              ) : null}

              {step === 2 ? (
                <>
                  <View className="gap-1 rounded-2xl border border-border bg-surface p-4" accessibilityRole="summary" accessibilityLabel="Bill summary">
                    <View className="min-h-12 flex-row items-center justify-between gap-2">
                      <Text className="text-title font-bold text-foreground">3 · Bill summary</Text>
                      <Badge label={totals.itemCount} tone="primary" accessibilityLabel={`${totals.itemCount} items`} />
                    </View>
                    {lines.map((line) => (
                      <View
                        key={line.key}
                        className="min-h-12 flex-row items-center justify-between gap-2"
                        accessibilityRole="text"
                        accessibilityLabel={`${line.name}, quantity ${line.quantity}, ${formatMoney(
                          (line.unitPriceMinor + line.addonTotalMinor) * line.quantity -
                            (line.discountMinor ?? lineDiscounts[line.key] ?? 0),
                          locale,
                        )}`}
                      >
                        <Text className="min-w-0 flex-1 text-label text-foreground" numberOfLines={1}>
                          {line.name} × {line.quantity}
                        </Text>
                        <Text className="text-label tabular-nums text-foreground">
                          {formatMoney(
                            (line.unitPriceMinor + line.addonTotalMinor) * line.quantity -
                              (line.discountMinor ?? lineDiscounts[line.key] ?? 0),
                            locale,
                          )}
                        </Text>
                      </View>
                    ))}
                    <View className="my-1 h-px bg-border" />
                    <Row label="Subtotal" value={formatMoney(totals.subtotalMinor, locale)} />
                    <Row
                      label="Line discounts"
                      value={`- ${formatMoney(totals.discountMinor - Math.min(charges.orderDiscountMinor, totals.discountMinor), locale)}`}
                    />
                    <Row
                      label="Bill discount"
                      value={`- ${formatMoney(Math.min(charges.orderDiscountMinor, totals.discountMinor), locale)}`}
                    />
                    {totals.serverProvided ? (
                      <>
                        <Row label="CGST" value={formatMoney(totals.cgstMinor, locale)} />
                        <Row label="SGST" value={formatMoney(totals.sgstMinor, locale)} />
                        <Row label="IGST" value={formatMoney(totals.igstMinor, locale)} />
                      </>
                    ) : null}
                    <Row
                      label={totals.serverProvided ? "Tax (server)" : "Tax (calculated at checkout)"}
                      value={formatMoney(totals.taxMinor, locale)}
                    />
                    <View className="my-1 h-px bg-border" />
                    <Row label="Total" value={formatMoney(totals.totalMinor, locale)} bold />
                  </View>

                  <View className="gap-2 rounded-2xl border border-border bg-surface p-4">
                    <View className="min-h-12 flex-row items-center justify-between gap-2" accessibilityRole="text" accessibilityLabel={`Customer: ${customerName ?? "none attached"}`}>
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
                    <View className="min-h-12 flex-row items-center justify-between gap-2" accessibilityRole="text" accessibilityLabel="Branch">
                      <Text className="text-label text-muted-foreground">Branch</Text>
                      {branchesQuery.isPending ? (
                        <SkeletonLine width={120} />
                      ) : branchesQuery.isError ? (
                        <View className="flex-row items-center gap-2">
                          <MaterialCommunityIcons name="alert-circle-outline" size={16} color={palette.danger} />
                          <Button label="Retry" variant="ghost" size="sm" onPress={() => void branchesQuery.refetch()} />
                        </View>
                      ) : (
                        <Text className="text-label text-foreground" numberOfLines={1}>
                          {usePreferencesStore.getState().branchId ?? branchesQuery.data?.[0]?.id ?? "Default branch"}
                        </Text>
                      )}
                    </View>
                  </View>
                </>
              ) : null}

              {step === 3 ? (
                <View className="gap-2 rounded-2xl border border-border bg-surface-raised p-4">
                  <Text className="text-title font-bold text-foreground" accessibilityRole="header">
                    4 · Confirm sale
                  </Text>
                  <Row label="Method" value={METHOD_LABELS[method]} />
                  {method === "CASH" ? (
                    <>
                      <Row label="Cash received" value={formatMoney(tenderedMinor, locale)} />
                      <Row label="Change" value={formatMoney(Math.max(0, changeMinor), locale)} />
                    </>
                  ) : null}
                  <View className="my-1 h-px bg-border" />
                  <Row label="Total to collect" value={formatMoney(totals.totalMinor, locale)} bold />
                  <View className="mt-2 flex-row items-start gap-2" accessibilityRole="text">
                    <MaterialCommunityIcons name="shield-check-outline" size={18} color={palette.mutedForeground} />
                    <Text className="min-w-0 flex-1 text-caption text-muted-foreground">
                      {connectionStatus === "offline"
                        ? "The sale is saved locally first and sent when you reconnect."
                        : "Order and payment use the same idempotency key, so a retry cannot double-charge."}
                    </Text>
                  </View>
                </View>
              ) : null}
            </View>
          </ScrollView>

          <View className="shrink-0 gap-2 border-t border-border bg-surface-raised px-4 pb-safe pt-3">
            {step < 3 ? (
              <View className="flex-row gap-2">
                {step > 0 ? (
                  <View className="min-w-28">
                    <Button label="Back" variant="secondary" onPress={goBackStep} disabled={busy} />
                  </View>
                ) : null}
                <View className="min-w-0 flex-1">
                  <Button
                    label="Continue"
                    onPress={goNextStep}
                    disabled={busy || (step === 1 && insufficient)}
                    accessibilityLabel="Continue to next checkout step"
                  />
                </View>
              </View>
            ) : (
              <Button
                label={busy ? "Processing…" : `Pay ${formatMoney(totals.totalMinor, locale)}`}
                size="lg"
                block
                loading={busy}
                disabled={insufficient || totals.itemCount === 0}
                onPress={() => void handlePay()}
                accessibilityLabel={`Pay ${formatMoney(totals.totalMinor, locale)}`}
              />
            )}
          </View>
        </>
      )}
    </KeyboardAvoidingView>
  );
}

function Row({ label, value, bold = false }: { label: string; value: string; bold?: boolean }) {
  return (
    <View
      className="min-h-12 flex-row items-center justify-between gap-3"
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${label}: ${value}`}
    >
      <Text className={`text-label ${bold ? "font-bold text-foreground" : "text-muted-foreground"}`}>{label}</Text>
      <Text className={`text-label tabular-nums ${bold ? "font-bold text-foreground" : "text-foreground"}`}>{value}</Text>
    </View>
  );
}
