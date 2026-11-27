import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { FlashListProps } from "@shopify/flash-list";
import type { CustomerRecord } from "@/hooks/useApiQueries";
import { useCallback, useMemo, useState, type ReactElement } from "react";
import { RefreshControl, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AppInput,
  Badge,
  BottomSheet,
  Button,
  Chip,
  EmptyState,
  PressableScale,
  SearchBar,
  SkeletonRow,
  StyledFlashList,
} from "@/components/design-system";
import { friendlyApiMessage } from "@/lib/api/errors";
import { useResolvedPalette } from "@/theme/useResolvedPalette";
import { useCustomersScreenData } from "./hooks";

type SheetMode = "form" | "loyalty" | "feedback" | null;
type LoyaltyType = "EARN" | "REDEEM";

/** StyledFlashList is remapped at runtime; keep a typed generic surface here. */
const CustomerList = StyledFlashList as <T>(
  props: FlashListProps<T> & { className?: string; contentContainerClassName?: string },
) => ReactElement | null;

function CustomerDetail({
  customer,
  canManage,
  onEdit,
  onLoyalty,
  onFeedback,
}: {
  customer: CustomerRecord;
  canManage: boolean;
  onEdit: () => void;
  onLoyalty: () => void;
  onFeedback: () => void;
}) {
  const palette = useResolvedPalette();
  return (
    <View className="gap-3">
      <View className="flex-row items-center justify-between gap-2">
        <Text className="min-w-0 flex-1 text-card-title font-bold text-foreground" numberOfLines={1}>
          {customer.name}
        </Text>
        <Badge label={`${Math.round(Number(customer.loyaltyPoints ?? 0))} points`} tone="primary" />
      </View>
      <View className="gap-2 rounded-lg border border-border bg-surface p-4">
        <View className="min-h-12 flex-row items-center justify-between gap-3 border-b border-border">
          <Text className="text-caption text-muted-foreground">Phone</Text>
          <Text className="text-label text-foreground" numberOfLines={1}>
            {customer.phone || "Not recorded"}
          </Text>
        </View>
        <View className="min-h-12 flex-row items-center justify-between gap-3 border-b border-border">
          <Text className="text-caption text-muted-foreground">Email</Text>
          <Text className="text-label text-foreground" numberOfLines={1}>
            {customer.email || "Not recorded"}
          </Text>
        </View>
        <View className="min-h-12 flex-row items-center justify-between gap-3">
          <Text className="text-caption text-muted-foreground">Loyalty points</Text>
          <Text className="text-label font-bold tabular-nums text-foreground">
            {Math.round(Number(customer.loyaltyPoints ?? 0))}
          </Text>
        </View>
      </View>
      {canManage ? (
        <View className="gap-2">
          <Button
            label="Edit customer"
            variant="secondary"
            size="sm"
            onPress={onEdit}
            iconLeft={<MaterialCommunityIcons name="pencil-outline" size={18} color={palette.foreground} />}
          />
          <Button
            label="Adjust loyalty points"
            variant="secondary"
            size="sm"
            onPress={onLoyalty}
            iconLeft={<MaterialCommunityIcons name="star-outline" size={18} color={palette.foreground} />}
          />
          <Button
            label="Record feedback"
            variant="secondary"
            size="sm"
            onPress={onFeedback}
            iconLeft={<MaterialCommunityIcons name="comment-outline" size={18} color={palette.foreground} />}
          />
        </View>
      ) : (
        <Text className="text-caption text-muted-foreground">
          Your role can view customers but needs customers.manage to edit them.
        </Text>
      )}
    </View>
  );
}

/** Searchable customer directory with sheets for create/edit, loyalty and feedback. */
export function CustomersScreen() {
  const palette = useResolvedPalette();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  const [search, setSearch] = useState("");
  const [sheet, setSheet] = useState<SheetMode>(null);
  const [editing, setEditing] = useState<CustomerRecord | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [loyaltyType, setLoyaltyType] = useState<LoyaltyType>("EARN");
  const [points, setPoints] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  const { canManage, customers, validate, create, update, loyalty, feedback } = useCustomersScreenData(search);
  const rows = useMemo(() => customers.data ?? [], [customers.data]);
  const selected = useMemo(
    () => rows.find((customer) => customer.id === selectedId) ?? null,
    [rows, selectedId],
  );

  const openForm = useCallback(
    (customer: CustomerRecord | null) => {
      setEditing(customer);
      setName(customer?.name ?? "");
      setPhone(customer?.phone ?? "");
      setEmail(customer?.email ?? "");
      setFormError(null);
      setSheet("form");
    },
    [],
  );

  const submitForm = useCallback(async () => {
    if (!canManage) return;
    const result = validate({ name, phone, email });
    if (result.error || !result.data) {
      setFormError(result.error ?? "Check the customer details and try again.");
      return;
    }
    setFormError(null);
    try {
      if (editing) {
        await update.mutateAsync({ id: editing.id, payload: result.data });
      } else {
        await create.mutateAsync(result.data);
      }
      setSheet(null);
    } catch (error) {
      setFormError(friendlyApiMessage(error));
    }
  }, [canManage, create, editing, email, name, phone, update, validate]);

  const submitLoyalty = useCallback(async () => {
    if (!canManage || !selected) return;
    const value = Number(points);
    if (!Number.isFinite(value) || value <= 0) {
      setActionError("Enter a positive number of points.");
      return;
    }
    setActionError(null);
    try {
      await loyalty.mutateAsync({ customerId: selected.id, points: Math.round(value), type: loyaltyType });
      setPoints("");
      setSheet(null);
    } catch (error) {
      setActionError(friendlyApiMessage(error));
    }
  }, [canManage, loyalty, loyaltyType, points, selected]);

  const submitFeedback = useCallback(async () => {
    if (!canManage || !selected) return;
    if (rating < 1 || rating > 5 || !comment.trim()) {
      setActionError("Choose a rating and enter a short comment.");
      return;
    }
    setActionError(null);
    try {
      await feedback.mutateAsync({ customerId: selected.id, rating, comment: comment.trim() });
      setComment("");
      setSheet(null);
    } catch (error) {
      setActionError(friendlyApiMessage(error));
    }
  }, [canManage, comment, feedback, rating, selected]);

  const renderItem = useCallback(
    ({ item }: { item: CustomerRecord }) => (
      <PressableScale
        onPress={() => {
          setSelectedId(item.id);
          if (!isTablet) setSheet(null);
        }}
        accessibilityRole="button"
        accessibilityLabel={`${item.name}, ${Math.round(Number(item.loyaltyPoints ?? 0))} loyalty points`}
        className="min-h-12 w-full gap-2 rounded-lg border border-border bg-surface p-3 shadow-sm active:bg-muted"
      >
        <View className="flex-row items-center justify-between gap-3">
          <Text className="min-w-0 flex-1 text-card-title font-bold text-foreground" numberOfLines={1}>
            {item.name}
          </Text>
          <Badge label={`${Math.round(Number(item.loyaltyPoints ?? 0))} pts`} tone="neutral" />
        </View>
        <Text className="text-caption text-muted-foreground" numberOfLines={1}>
          {item.phone || "No phone"}
          {item.email ? ` · ${item.email}` : ""}
        </Text>
      </PressableScale>
    ),
    [isTablet],
  );

  const busy = create.isPending || update.isPending || loyalty.isPending || feedback.isPending;

  return (
    <View className="flex-1 flex-col bg-background md:flex-row" style={{ paddingBottom: Math.max(insets.bottom, 8) }}>
      <View className="min-h-0 flex-1">
        <CustomerList<CustomerRecord>
          data={rows}
          keyExtractor={(customer: CustomerRecord) => customer.id}
          renderItem={renderItem}
          contentContainerClassName="flex-grow px-4 pt-4 md:px-6"
          refreshControl={<RefreshControl refreshing={customers.isFetching} onRefresh={() => void customers.refetch()} />}
          ListHeaderComponent={
            <View className="mb-3 gap-3">
              <View className="flex-row items-center justify-between gap-2">
                <View className="min-w-0 flex-1 gap-1">
                  <Text className="text-section-title font-bold text-foreground">Customers</Text>
                  <Text className="text-caption text-muted-foreground">Directory, loyalty and feedback</Text>
                </View>
                {canManage ? (
                  <Button label="Add customer" size="sm" onPress={() => openForm(null)} />
                ) : null}
              </View>
              <SearchBar value={search} onChangeText={setSearch} placeholder="Search name or phone" />
              {customers.isLoading ? (
                <View className="gap-2" accessibilityRole="progressbar" accessibilityLabel="Loading customers">
                  <SkeletonRow />
                  <SkeletonRow />
                  <SkeletonRow />
                </View>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            customers.isLoading ? null : customers.isError ? (
              <EmptyState
                title="Couldn't load customers"
                description={`${friendlyApiMessage(customers.error)} Check the server connection and your customers.view grant.`}
                icon={<MaterialCommunityIcons name="wifi-off" size={32} color={palette.warning} />}
                tone="warning"
                actionLabel="Try again"
                onAction={() => void customers.refetch()}
              />
            ) : (
              <EmptyState
                title={search ? "No customers found" : "No customers yet"}
                description={
                  search
                    ? "Try a different name or phone number."
                    : "Customers created on the desktop app or here will appear in this directory."
                }
                icon={<MaterialCommunityIcons name="account-search-outline" size={32} color={palette.mutedForeground} />}
              />
            )
          }
        />
      </View>

      {isTablet ? (
        <View className="w-full gap-3 border-l border-border bg-background p-4 md:w-2/5">
          {selected ? (
            <CustomerDetail
              customer={selected}
              canManage={canManage}
              onEdit={() => openForm(selected)}
              onLoyalty={() => setSheet("loyalty")}
              onFeedback={() => setSheet("feedback")}
            />
          ) : (
            <EmptyState
              title="Select a customer"
              description="Details, loyalty and feedback appear here."
              icon={<MaterialCommunityIcons name="account-outline" size={32} color={palette.mutedForeground} />}
            />
          )}
        </View>
      ) : null}

      {!isTablet ? (
        <BottomSheet
          visible={selected !== null && sheet === null}
          onClose={() => setSelectedId(null)}
          title={selected ? selected.name : "Customer"}
          snapPoints={["60%"]}
          accessibilityLabel="Customer details"
        >
          {selected ? (
            <CustomerDetail
              customer={selected}
              canManage={canManage}
              onEdit={() => openForm(selected)}
              onLoyalty={() => setSheet("loyalty")}
              onFeedback={() => setSheet("feedback")}
            />
          ) : null}
        </BottomSheet>
      ) : null}

      <BottomSheet
        visible={sheet === "form"}
        onClose={() => setSheet(null)}
        title={editing ? "Edit customer" : "Add customer"}
        snapPoints={["80%"]}
        accessibilityLabel="Customer form"
      >
        <ScrollView contentContainerClassName="gap-3" keyboardShouldPersistTaps="handled">
          <AppInput
            label="Name"
            value={name}
            onChangeText={setName}
            placeholder="Customer name"
            error={formError ?? undefined}
          />
          <AppInput
            label="Phone"
            value={phone}
            onChangeText={setPhone}
            placeholder="9876543210"
            keyboardType="phone-pad"
          />
          <AppInput label="Email" value={email} onChangeText={setEmail} placeholder="optional@example.com" />
          <Button label="Save" variant="primary" loading={busy} onPress={() => void submitForm()} />
          <Button label="Cancel" variant="ghost" onPress={() => setSheet(null)} />
        </ScrollView>
      </BottomSheet>

      <BottomSheet
        visible={sheet === "loyalty"}
        onClose={() => setSheet(null)}
        title="Adjust loyalty points"
        snapPoints={["55%"]}
        accessibilityLabel="Loyalty points adjustment"
      >
        <ScrollView contentContainerClassName="gap-3" keyboardShouldPersistTaps="handled">
          <View className="flex-row gap-2">
            <View className="flex-1">
              <Chip label="Earn" selected={loyaltyType === "EARN"} onPress={() => setLoyaltyType("EARN")} />
            </View>
            <View className="flex-1">
              <Chip label="Redeem" selected={loyaltyType === "REDEEM"} onPress={() => setLoyaltyType("REDEEM")} />
            </View>
          </View>
          <AppInput
            label="Points"
            value={points}
            onChangeText={setPoints}
            placeholder="10"
            keyboardType="numeric"
            error={actionError ?? undefined}
          />
          <Button label="Save points" variant="primary" loading={busy} onPress={() => void submitLoyalty()} />
          <Button label="Cancel" variant="ghost" onPress={() => setSheet(null)} />
        </ScrollView>
      </BottomSheet>

      <BottomSheet
        visible={sheet === "feedback"}
        onClose={() => setSheet(null)}
        title="Record feedback"
        snapPoints={["70%"]}
        accessibilityLabel="Customer feedback form"
      >
        <ScrollView contentContainerClassName="gap-3" keyboardShouldPersistTaps="handled">
          <View className="gap-2">
            <Text className="text-label font-semibold text-foreground">Rating</Text>
            <View className="flex-row flex-wrap gap-2">
              {[1, 2, 3, 4, 5].map((value) => (
                <View key={value} className="min-w-12 flex-1">
                  <Chip
                    label={String(value)}
                    selected={rating === value}
                    onPress={() => setRating(value)}
                    accessibilityLabel={`${value} stars`}
                  />
                </View>
              ))}
            </View>
          </View>
          <AppInput
            label="Comment"
            value={comment}
            onChangeText={setComment}
            placeholder="What did the customer say?"
            multiline
            error={actionError ?? undefined}
          />
          <Button label="Save feedback" variant="primary" loading={busy} onPress={() => void submitFeedback()} />
          <Button label="Cancel" variant="ghost" onPress={() => setSheet(null)} />
        </ScrollView>
      </BottomSheet>
    </View>
  );
}
