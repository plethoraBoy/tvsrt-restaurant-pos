import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { Locale } from "@restaurant-pos/configuration";
import { formatDateTime, PERMISSIONS } from "@restaurant-pos/shared";
import { FlashList, type ListRenderItem } from "@shopify/flash-list";
import { memo, useCallback, useMemo, useState } from "react";
import { RefreshControl, Text, View } from "react-native";
import {
  AppCard,
  AppInput,
  Badge,
  Button,
  EmptyState,
  Skeleton,
  haptic,
} from "@/components/design-system";
import { parseMoneyInputToMinor } from "@/features/sell/cart";
import { SHIFT_MANAGE_PERMISSION } from "@/features/settings/screenAccess";
import { usePosDashboard, usePosSales } from "@/features/reports/hooks";
import { friendlyApiMessage } from "@/lib/api/errors";
import { buildShiftSummary } from "@/lib/api/reports";
import { formatMoney } from "@/lib/money";
import { useAccess } from "@/providers/AccessProvider";
import { useLocale } from "@/providers/LocaleProvider";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import { expectedTillMinor, shiftVarianceMinor, type ShiftView } from "./balance";
import { useCloseShift, useOpenShift, useShifts } from "./hooks";

/** One memoized shift history row. */
const ShiftRow = memo(function ShiftRow({ item, locale }: { item: ShiftView; locale: Locale }) {
  return (
    <View
      className="min-h-16 w-full gap-1 rounded-2xl border border-border bg-surface px-3 py-2.5 shadow-sm"
      accessibilityRole="none"
      accessibilityLabel={`Shift ${item.startTime ? formatDateTime(item.startTime, locale) : ""}, ${item.status}`}
    >
      <View className="min-h-12 flex-row items-center justify-between gap-2">
        <Text className="min-w-0 flex-1 text-card-title font-bold text-foreground" numberOfLines={1}>
          {item.startTime ? formatDateTime(item.startTime, locale) : "Shift"}
        </Text>
        <Badge label={item.status} tone={item.status === "OPEN" ? "warning" : "success"} dot />
      </View>
      <View className="flex-row items-center justify-between gap-2">
        <Text className="min-w-0 flex-1 text-caption text-muted-foreground" numberOfLines={1}>
          Opened {formatMoney(item.openingCashMinor, locale)}
        </Text>
        <Text className="shrink-0 text-caption tabular-nums text-foreground" numberOfLines={1}>
          {item.closingCashMinor === null
            ? "Not counted"
            : `Closed ${formatMoney(item.closingCashMinor, locale)}`}
        </Text>
      </View>
    </View>
  );
});

/** Two-line placeholder matching ShiftRow. */
function ShiftSkeleton() {
  return (
    <View className="gap-2 rounded-2xl border border-border bg-surface p-3">
      <View className="flex-row justify-between gap-3">
        <Skeleton width="45%" height={16} />
        <Skeleton width={64} height={20} />
      </View>
      <Skeleton width="60%" height={12} />
    </View>
  );
}

/** Shift open/close with a cash count and variance in integer minor units. */
export function ShiftScreenContent() {
  const palette = useResolvedPalette();
  const { locale } = useLocale();
  const { can } = useAccess();
  const canView = can(PERMISSIONS.staff.view);
  const canManage = can(SHIFT_MANAGE_PERMISSION);
  const shiftsQuery = useShifts();
  const salesQuery = usePosSales();
  const dashboardQuery = usePosDashboard();
  const openShift = useOpenShift();
  const closeShift = useCloseShift();
  const [openingCash, setOpeningCash] = useState("");
  const [countedCash, setCountedCash] = useState("");
  const [error, setError] = useState<string | null>(null);

  const shifts = useMemo(() => shiftsQuery.data ?? [], [shiftsQuery.data]);
  const active = useMemo(() => shifts.find((shift) => shift.status === "OPEN") ?? null, [shifts]);
  const cashSalesMinor = useMemo(() => {
    if (!salesQuery.data || !dashboardQuery.data) return 0;
    return buildShiftSummary(dashboardQuery.data, salesQuery.data).cashMinor;
  }, [salesQuery.data, dashboardQuery.data]);
  const expectedMinor = active ? expectedTillMinor(active.openingCashMinor, cashSalesMinor) : 0;
  const countedMinor = parseMoneyInputToMinor(countedCash);
  const liveVariance = active && countedCash.trim() ? shiftVarianceMinor({ ...active, closingCashMinor: countedMinor }, cashSalesMinor) : null;
  const recordedVariance = active ? shiftVarianceMinor(active, cashSalesMinor) : null;

  const handleOpen = () => {
    const minor = parseMoneyInputToMinor(openingCash);
    if (minor < 0) {
      setError("Enter a valid opening cash amount.");
      haptic("error");
      return;
    }
    setError(null);
    openShift.mutate(minor, {
      onSuccess: () => {
        haptic("success");
        setOpeningCash("");
      },
      onError: (mutationError) => {
        haptic("error");
        setError(friendlyApiMessage(mutationError));
      },
    });
  };

  const handleClose = () => {
    if (!active) return;
    if (!countedCash.trim()) {
      setError("Count the cash in the drawer before closing.");
      haptic("error");
      return;
    }
    setError(null);
    closeShift.mutate(
      { shiftId: active.id, closingCashMinor: countedMinor },
      {
        onSuccess: () => {
          haptic("success");
          setCountedCash("");
        },
        onError: (mutationError) => {
          haptic("error");
          setError(friendlyApiMessage(mutationError));
        },
      },
    );
  };

  const renderItem = useCallback<ListRenderItem<ShiftView>>(
    ({ item }) => <ShiftRow item={item} locale={locale} />,
    [locale],
  );
  const keyExtractor = useCallback((shift: ShiftView) => shift.id, []);

  if (!canView) {
    return (
      <View className="flex-1 items-center justify-center bg-background px-4">
        <EmptyState
          title="Shifts aren't available"
          description="Your role needs staff.view to see shift history."
          icon={<MaterialCommunityIcons name="lock-outline" size={40} color={palette.mutedForeground} />}
        />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <FlashList
        data={shifts}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        drawDistance={300}
        contentContainerStyle={{ paddingBottom: 24, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={shiftsQuery.isFetching} onRefresh={() => void shiftsQuery.refetch()} />
        }
        ListHeaderComponent={
          <View className="mx-auto w-full max-w-[1100px] gap-3 px-4 pb-4 pt-3 md:px-6">
            <View className="gap-0.5">
              <Text className="text-section font-extrabold text-foreground">Shift & cash count</Text>
              <Text className="text-caption text-muted-foreground">Till balance, variance and shift history</Text>
            </View>

            {active ? (
              <AppCard className="gap-3 border-primary">
                <View className="min-h-12 flex-row items-center justify-between gap-2">
                  <View className="min-w-0 flex-1 flex-row items-center gap-2">
                    <MaterialCommunityIcons name="cash-register" size={20} color={palette.primary} />
                    <Text className="text-title font-bold text-foreground" numberOfLines={1}>
                      Shift is open
                    </Text>
                  </View>
                  <Badge label={active.status} tone="warning" dot />
                </View>
                <Text className="text-caption text-muted-foreground" numberOfLines={1}>
                  Opened {active.startTime ? formatDateTime(active.startTime, locale) : "just now"} · float{" "}
                  {formatMoney(active.openingCashMinor, locale)}
                </Text>
                <View className="min-h-12 flex-row items-center justify-between gap-2 border-t border-border pt-1">
                  <Text className="min-w-0 flex-1 text-body text-muted-foreground" numberOfLines={1}>
                    Expected till (float + cash sales)
                  </Text>
                  <Text className="shrink-0 text-label font-bold tabular-nums text-foreground">
                    {formatMoney(expectedMinor, locale)} · {expectedMinor} minor units
                  </Text>
                </View>
                {recordedVariance !== null ? (
                  <View className="min-h-12 flex-row items-center justify-between gap-2">
                    <Text className="min-w-0 flex-1 text-body text-muted-foreground" numberOfLines={1}>
                      Recorded variance
                    </Text>
                    <Text className="shrink-0 text-label font-semibold tabular-nums text-foreground">
                      {formatMoney(recordedVariance, locale)} · {recordedVariance} minor units
                    </Text>
                  </View>
                ) : null}

                {canManage ? (
                  <View className="gap-2 border-t border-border pt-3">
                    <AppInput
                      label="Counted closing cash"
                      value={countedCash}
                      onChangeText={(value) => {
                        setCountedCash(value);
                        setError(null);
                      }}
                      placeholder="0.00"
                      keyboardType="decimal-pad"
                      error={error}
                      helperText="Count coins and notes in the drawer, then close the shift."
                    />
                    {liveVariance !== null ? (
                      <View className="min-h-12 flex-row items-center justify-between gap-2 rounded-xl border border-border bg-muted px-3">
                        <Text className="min-w-0 flex-1 text-body text-muted-foreground" numberOfLines={1}>
                          Variance if closed now
                        </Text>
                        <Text className="shrink-0 text-label font-bold tabular-nums text-foreground">
                          {formatMoney(liveVariance, locale)} · {liveVariance} minor units
                        </Text>
                      </View>
                    ) : null}
                    <Button
                      label={closeShift.isPending ? "Closing…" : "Close shift"}
                      variant="primary"
                      onPress={handleClose}
                      loading={closeShift.isPending}
                      iconLeft={<MaterialCommunityIcons name="cash-register" size={18} color={palette.primaryForeground} />}
                    />
                  </View>
                ) : (
                  <Text className="text-caption text-muted-foreground">
                    Your role can view shifts but needs staff.manage to close them.
                  </Text>
                )}
              </AppCard>
            ) : canManage ? (
              <AppCard className="gap-3">
                <View className="min-h-12 flex-row items-center gap-2">
                  <MaterialCommunityIcons name="cash-register" size={20} color={palette.primary} />
                  <Text className="text-title font-bold text-foreground">Open a shift</Text>
                </View>
                <AppInput
                  label="Opening cash float"
                  value={openingCash}
                  onChangeText={(value) => {
                    setOpeningCash(value);
                    setError(null);
                  }}
                  placeholder="0.00"
                  keyboardType="decimal-pad"
                  error={error}
                  helperText="Enter the cash you are placing in the drawer."
                />
                <Button
                  label={openShift.isPending ? "Opening…" : "Open shift"}
                  onPress={handleOpen}
                  loading={openShift.isPending}
                  iconLeft={<MaterialCommunityIcons name="cash-register" size={18} color={palette.primaryForeground} />}
                />
              </AppCard>
            ) : (
              <EmptyState
                title="No open shift"
                description="A manager needs to open a shift before sales can be counted."
                icon={<MaterialCommunityIcons name="cash-register" size={40} color={palette.mutedForeground} />}
              />
            )}
          </View>
        }
        ListEmptyComponent={
          shiftsQuery.isLoading ? (
            <View
              className="mx-auto w-full max-w-[1100px] gap-2 px-4 md:px-6"
              accessibilityRole="progressbar"
              accessibilityLabel="Loading shifts"
            >
              <ShiftSkeleton />
              <ShiftSkeleton />
            </View>
          ) : shiftsQuery.isError ? (
            <EmptyState
              title="Couldn't load shifts"
              description={friendlyApiMessage(shiftsQuery.error)}
              actionLabel="Try again"
              onAction={() => void shiftsQuery.refetch()}
              icon={<MaterialCommunityIcons name="wifi-off" size={40} color={palette.mutedForeground} />}
              tone="warning"
            />
          ) : (
            <EmptyState
              title="No shifts yet"
              description="Open a shift to start counting cash."
              icon={<MaterialCommunityIcons name="cash-register" size={40} color={palette.mutedForeground} />}
            />
          )
        }
      />
    </View>
  );
}
